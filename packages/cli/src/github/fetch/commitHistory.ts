/**
 * Your commits, read from git history rather than from search: every non-merge commit you authored
 * in the period, on the default branch of every repo you can open, each one counted once.
 *
 * Why not commit search: its index misses commits, it counts words instead of credits, and its
 * total and the contributions count describe different populations (the latter leaves out private
 * repos, keeps rewritten history and includes merges), so no share built from them is right.
 *
 * Three phases, all GraphQL, each call batching many repos:
 *   1. CommitRepos    repos you own or can push to, newest push first, plus public ones you contributed to
 *   2. CommitCounts   per repo: the head commit, and how many commits in the period are yours / anyone's
 *   3. CommitHistory  pages of your commits, split by date so they can be read side by side
 *
 * Phases 2 and 3 are pinned to the head commit seen in phase 1, so cached and fresh pages always
 * describe the same history. The list is complete only when every page of every repo was read and
 * the pages add up to GitHub's own count.
 */
import type { Coverage } from '../../analytics/models';
import { normCommitGql } from '../normalize';
import { commitCountsQuery, commitHistoryQuery, COMMIT_REPOS_QUERY } from '../queries';
import { contributionWindow, endOfDay, inRange, periodMonths, qFrom, spreadOrder, startOfLocalDay } from '../range';
import { GhCallError } from '../runner/errors';
import type { GhCommit, GhRepoRef, GqlAnswer } from '../types';
import { addWarnings, fmtN, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

const DAY = 86_400_000;
/** Repos per CommitCounts call. */
export const COUNT_BATCH = 50;
/** History pages per CommitHistory call. */
export const HISTORY_BATCH = 15;
const PAGE = 100;
/** Commits per window on average: small enough to read side by side, big enough not to ask for empty ones. */
const PER_WINDOW = 100;
/** Commits can land after they were written (rebases): how far past a finished period to look. */
const LANDING_DAYS = 90;

/** A repo with commits in the period. */
export interface CommitRepo {
  ref: GhRepoRef;
  isFork: boolean;
  /** head of the default branch */
  oid: string;
  /** your commits, merges included */
  mine: number;
  /** everyone's commits */
  all: number;
}

export interface CommitHistoryState {
  repos: CommitRepo[];
  /** committer-date window every history call uses */
  since: string;
  until: string;
}

interface Task {
  repo: CommitRepo;
  since: string;
  until: string;
  after: string | null;
  page: number;
}

const iso = (t: number) => `${new Date(t).toISOString().slice(0, 19)}Z`;

/** Consecutive windows over since..until, sized for about PER_WINDOW commits each. */
export function historyWindows(since: string, until: string, commits: number): { since: string; until: string }[] {
  const a = Date.parse(since);
  const b = Date.parse(until);
  const days = Math.max(1, Math.ceil((b - a) / DAY));
  const n = commits <= PAGE ? 1 : Math.min(days, Math.ceil(commits / PER_WINDOW));
  const step = Math.ceil((b + 1000 - a) / 1000 / n) * 1000;
  const out: { since: string; until: string }[] = [];
  for (let t = a; t <= b; t += step) out.push({ since: iso(t), until: iso(Math.min(b, t + step - 1000)) });
  return out;
}

export function createCommitHistoryFetcher(ctx: FetchCtx, state: CommitHistoryState, opts: { priority?: number; maxCalls?: number; now?: Date } = {}): Fetcher {
  const months = periodMonths(ctx.range);
  const from = startOfLocalDay(ctx.range.from);
  const to = endOfDay(ctx.range.to);
  state.since = qFrom(ctx.range);
  state.until = iso(Math.min(to.getTime() + LANDING_DAYS * DAY, Math.max(to.getTime(), endOfDay(opts.now ?? new Date()).getTime())));

  let userId = '';
  let listed = false;
  let after: string | null = null;
  const names: string[] = [];
  let toCount: string[][] = [];
  let tasks: Task[] = [];
  /** batches cut in half after a call failed */
  const splits: Task[][] = [];
  let readPagesStarted = false;
  /** something is missing: a repo, a page, or a total that does not add up */
  let broken = false;
  const readPer = new Map<string, number>();
  const kept = new Map<string, { commit: GhCommit; rank: number }>();
  let inFlight = 0;
  let wake: (() => void)[] = [];

  /** The same commit in two repos is one commit; it is shown in the public, non-fork, busiest one. */
  const rankOf = (r: CommitRepo) => (r.ref.isPrivate ? 0 : 2e9) + (r.isFork ? 0 : 1e9) + r.all;

  const list = () => [...kept.values()].map((k) => k.commit).sort((a, b) => Date.parse(b.authoredAt) - Date.parse(a.authoredAt) || a.sha.localeCompare(b.sha));

  function publish(): void {
    ctx.ds.commits = list();
  }

  async function readRepos(): Promise<void> {
    const cursor = after;
    const { data, warnings } = await ctx.runner.graphql<any>('CommitRepos', COMMIT_REPOS_QUERY, { login: ctx.login, ...contributionWindow(ctx.range), after: cursor });
    addWarnings(ctx, warnings);
    const u = data?.user;
    if (!u?.id) throw new GhCallError('graphql', 'GitHub returned no repositories');
    userId = u.id;
    const seen = new Set(names);
    const add = (n: unknown) => {
      if (typeof n === 'string' && !seen.has(n)) {
        seen.add(n);
        names.push(n);
      }
    };
    if (cursor === null) for (const c of u.contributionsCollection?.commitContributionsByRepository ?? []) add(c?.repository?.nameWithOwner);
    const conn = u.repositories;
    const nodes: any[] = (conn?.nodes ?? []).filter(Boolean);
    const recent = nodes.filter((n) => typeof n.pushedAt === 'string' && Date.parse(n.pushedAt) >= from.getTime());
    for (const n of recent) add(n.nameWithOwner);
    after = conn?.pageInfo?.endCursor ?? null;
    // Newest push first: once a page reaches repos not pushed to since the period began, the rest are too.
    if (!conn?.pageInfo?.hasNextPage || !after || recent.length < nodes.length) {
      listed = true;
      for (let i = 0; i < names.length; i += COUNT_BATCH) toCount.push(names.slice(i, i + COUNT_BATCH));
      f.ok = true;
      publish();
    }
  }

  async function countRepos(batch: string[]): Promise<void> {
    const vars: Record<string, unknown> = { id: userId, since: state.since, until: state.until };
    batch.forEach((name, i) => {
      const [owner, repo] = name.split('/');
      vars[`o${i}`] = owner;
      vars[`n${i}`] = repo;
    });
    const { data, warnings, cut } = await ctx.runner.graphql<any>('CommitCounts', commitCountsQuery(batch.length), vars);
    if (cut) throw new GhCallError('graphql', warnings[0] ?? 'incomplete answer', undefined, true);
    addWarnings(ctx, warnings);
    batch.forEach((name, i) => {
      const r = data?.[`r${i}`];
      if (!r) {
        broken = true;
        return;
      }
      const head = r.defaultBranchRef?.target;
      if (!r.defaultBranchRef) return; // an empty repo
      if (typeof head?.mine?.totalCount !== 'number' || typeof head?.all?.totalCount !== 'number') {
        broken = true;
        return;
      }
      if (!head.mine.totalCount) return;
      const repo: CommitRepo = {
        ref: { name, owner: name.split('/')[0], isPrivate: !!r.isPrivate },
        isFork: !!r.isFork,
        oid: head.oid,
        mine: head.mine.totalCount,
        all: head.all.totalCount,
      };
      state.repos.push(repo);
      readPer.set(name, 0);
      for (const w of historyWindows(state.since, state.until, repo.mine)) tasks.push({ repo, ...w, after: null, page: 0 });
    });
    if (!toCount.length) spread();
  }

  /** First pages before second ones, and each repo's windows in spread order: any prefix covers the period. */
  function spread(): void {
    const byRepo = new Map<string, Task[]>();
    for (const t of tasks) byRepo.set(t.repo.ref.name, [...(byRepo.get(t.repo.ref.name) ?? []), t]);
    const keyed = [...byRepo.values()].flatMap((ts) => spreadOrder(ts.length).map((i, k) => ({ t: ts[i], at: (k + 0.5) / ts.length })));
    tasks = keyed.sort((a, b) => a.t.page - b.t.page || a.at - b.at).map((k) => k.t);
  }

  async function readPages(batch: Task[]): Promise<void> {
    const vars: Record<string, unknown> = { id: userId, first: PAGE };
    batch.forEach((t, i) => {
      const [owner, repo] = t.repo.ref.name.split('/');
      Object.assign(vars, { [`o${i}`]: owner, [`n${i}`]: repo, [`h${i}`]: t.repo.oid, [`s${i}`]: t.since, [`u${i}`]: t.until, [`a${i}`]: t.after });
    });
    let res: GqlAnswer<any>;
    try {
      res = await ctx.runner.graphql<any>('CommitHistory', commitHistoryQuery(batch.length), vars);
      if (res.cut) throw new GhCallError('graphql', res.warnings[0] ?? 'incomplete answer', undefined, true);
    } catch (e) {
      if (!(e instanceof GhCallError)) {
        tasks.unshift(...batch); // nothing was read
        throw e;
      }
      // Too much for one answer: ask for less at a time, and give up on a single page that still fails.
      if (batch.length > 1) {
        const half = Math.ceil(batch.length / 2);
        splits.push(batch.slice(0, half), batch.slice(half));
      } else {
        broken = true;
        addWarnings(ctx, [`commits: some history was not read (${e.message.split('\n')[0].slice(0, 120)})`]);
      }
      return;
    }
    addWarnings(ctx, res.warnings);
    batch.forEach((t, i) => {
      const h = res.data?.[`r${i}`]?.object?.history;
      if (!h || !Array.isArray(h.nodes)) {
        broken = true;
        return;
      }
      const nodes = h.nodes.filter(Boolean);
      readPer.set(t.repo.ref.name, (readPer.get(t.repo.ref.name) ?? 0) + nodes.length);
      const rank = rankOf(t.repo);
      for (const n of nodes) {
        if ((n.parents?.totalCount ?? 0) > 1) continue;
        const commit = normCommitGql(n, t.repo.ref);
        if (!commit || !inRange(commit.authoredAt, { from, to })) continue;
        const had = kept.get(commit.sha);
        if (!had || rank > had.rank) kept.set(commit.sha, { commit, rank });
      }
      if (h.pageInfo?.hasNextPage && h.pageInfo.endCursor) tasks.push({ ...t, after: h.pageInfo.endCursor, page: t.page + 1 });
    });
    publish();
  }
  /** The next call to make, chosen synchronously so parallel steps never pick the same work. */
  function pick(): (() => Promise<void>) | null {
    if (!listed) return inFlight ? null : readRepos;
    const counts = toCount.shift();
    if (counts) {
      return () =>
        countRepos(counts).catch((e) => {
          if (!(e instanceof GhCallError)) {
            toCount.unshift(counts); // nothing was read
            throw e;
          }
          if (counts.length > 1) toCount.unshift(counts.slice(0, counts.length >> 1), counts.slice(counts.length >> 1));
          else {
            broken = true;
            addWarnings(ctx, [`commits: a repository could not be read (${e.message.split('\n')[0].slice(0, 120)})`]);
          }
        });
    }
    // Wait for every count, so the pages can be spread over all repos.
    if (inFlight && !readPagesStarted) return null;
    const batch = splits.shift() ?? tasks.splice(0, HISTORY_BATCH);
    if (!batch.length) return null;
    readPagesStarted = true;
    return () => readPages(batch);
  }
  const pending = () => tasks.length + splits.reduce((s, b) => s + b.length, 0);
  const finished = () => listed && !toCount.length && !pending() && inFlight === 0;

  const f: Fetcher & { coverage(): Coverage } = {
    id: 'commits',
    priority: opts.priority ?? 5,
    minCalls: 3,
    maxCalls: opts.maxCalls ?? 90,
    parallel: 3,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      let job = pick();
      while (!job && inFlight > 0) {
        await new Promise<void>((r) => wake.push(r));
        job = pick();
      }
      if (!job || f.calls >= f.maxCalls) {
        f.done = true;
        return;
      }
      f.calls++;
      inFlight++;
      try {
        await job();
        f.failed = false;
      } finally {
        inFlight--;
        const w = wake;
        wake = [];
        w.forEach((r) => r());
        if (finished() || f.calls >= f.maxCalls) f.done = true;
      }
    },
    breadthRemaining() {
      if (f.done) return 0;
      const first = !listed ? 3 : toCount.length + Math.ceil((tasks.filter((t) => t.page === 0).length + splits.flat().length) / HISTORY_BATCH);
      return Math.max(0, Math.min(first, f.maxCalls - f.calls));
    },
    estimateRemaining() {
      if (f.done) return 0;
      const left = !listed ? 3 : toCount.length + splits.length + Math.ceil(tasks.length / HISTORY_BATCH);
      return Math.max(0, Math.min(Math.max(1, left), f.maxCalls - f.calls));
    },
    coverage(): Coverage {
      const complete = f.ok && !broken && finished() && state.repos.every((r) => readPer.get(r.ref.name) === r.mine);
      const seen = new Set<number>();
      for (const { commit } of kept.values()) seen.add(months.findIndex((m) => inRange(commit.authoredAt, m)));
      seen.delete(-1);
      return {
        read: kept.size,
        // How many are left cannot be known: merges and copies only show once they are read.
        total: complete ? kept.size : null,
        monthsRead: complete ? months.length : seen.size,
        monthsTotal: months.length,
        complete,
      };
    },
    progress() {
      if (!f.ok) return `commits ${f.failed ? '✗' : '–'}`;
      return `commits ${fmtN(kept.size)}${f.coverage().complete ? '' : ' (not all)'} ✓`;
    },
  };
  return f;
}
