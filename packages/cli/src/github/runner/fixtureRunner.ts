/**
 * Fixture runner: a GhRunner backed by in-memory maps or a directory of JSON files.
 * Used by tests and `--gh-fixtures <dir>`. Counts calls against the budget like the real runner.
 *
 * Directory layout:
 *   <dir>/<Op>.nodes.json          searchable: an array of search nodes. Filtered by `created:A..B`
 *                                  in $q, newest first, paged by $first with cursor "cursor:<offset>"
 *   <dir>/<Op>.page<N>.json        GraphQL response bodies ({data, errors?}); N from the cursor
 *                                  (cursors in fixtures end with the next page number, e.g. "cursor:2")
 *   <dir>/rest/searchCommits.nodes.json
 *                                  the account's commits, as search/commits items. Answers search/commits
 *                                  (filtered by `author-date:A..B`, paged by per_page/page) and the history
 *                                  ops CommitRepos, CommitCounts, CommitHistory and RepoPeople
 *   <dir>/rest/commitFiles.json    [{ sha, files }]: answers repos/{owner}/{repo}/commits/{sha}
 *   <dir>/months.json              optional per-month table (FixtureMonth[]) of the bigger year the
 *                                  sample is cut from. When present, every period-dependent answer
 *                                  respects the requested dates: Profile totals and calendar, Counts,
 *                                  MonthlyContributions and MonthlyPrCounts. Partial months are
 *                                  scaled by the days they overlap.
 *   <dir>/rest/<slug>.<n>.json     REST bodies; slug = camelCased path ("search/commits" -> "searchCommits"),
 *   <dir>/rest/<slug>.json         n = 1-based call count for that slug (falls back to the un-numbered file)
 *   (<dir>/../rest/ is also searched)
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { formatLocalDate } from '../../util/dateRange';
import type { Logger } from '../../util/logger';
import type { CallBudgetLike, GhRateLimitInfo, GhRunner } from '../types';
import { CallBudget } from './budget';
import { GhBudgetExhausted, GhCallError, GhRateLimitError, GhUnavailableError } from './errors';
import { classifyGhResult } from './runner';

export type FixtureFailure = 'rate-limit' | 'timeout' | 'auth' | 'not-installed' | 'error' | 'forbidden';

type JsonBody = Record<string, unknown> | unknown[] | string | number | boolean | null;
type GqlFixture = JsonBody | ((vars: Record<string, unknown>) => unknown);
type RestFixture = JsonBody | ((params: Record<string, string | number>, n: number) => unknown);

export interface FixtureMap {
  /** op name -> response body, array of bodies by page, or function of variables */
  graphql?: Record<string, GqlFixture>;
  /** REST path (exact, or prefix ending in '*') -> body or function */
  rest?: Record<string, RestFixture>;
  /** searchable GraphQL ops: op name -> search nodes (see <Op>.nodes.json) */
  nodes?: Record<string, unknown[]>;
  /** the account's commits, as search/commits items (see rest/searchCommits.nodes.json) */
  commitNodes?: unknown[];
  /** per-month table for period-aware answers (see <dir>/months.json) */
  months?: FixtureMonth[];
  /** op name or REST path -> injected failure */
  fail?: Record<string, FixtureFailure>;
  version?: string;
}

export interface FixtureRunnerOptions {
  maxCalls?: number;
  logger?: Logger;
}

export function restSlug(path: string): string {
  const parts = path.replace(/^\//, '').split(/[/_-]+/).filter(Boolean);
  return parts.map((p, i) => (i === 0 ? p : p[0].toUpperCase() + p.slice(1))).join('');
}

/** Page number from cursor-ish variables: trailing digits of `after`, else 1. */
export function pageFromVars(vars: Record<string, unknown>): number {
  for (const [k, v] of Object.entries(vars)) {
    if (!/after|cursor/i.test(k) || typeof v !== 'string') continue;
    const m = /(\d+)\s*$/.exec(v);
    if (m) return Number(m[1]);
  }
  return 1;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const FIXTURE_RATE = { cost: 1, remaining: 4900, resetAt: '2026-12-20T13:00:00Z' };

/** A search response over `nodes`, as GitHub would page it. */
export function searchNodesResponse(nodes: unknown[], vars: Record<string, unknown>): unknown {
  const q = String(vars.q ?? '');
  const m = rangeDays(q, '\\bcreated:');
  const merged = rangeDays(q, '\\bmerged:');
  const before = /\bcreated:<(\S+)/.exec(q)?.[1];
  const day = (iso: string) => formatLocalDate(new Date(iso));
  const list = (nodes as any[])
    .filter((n) => n && typeof n === 'object' && typeof n.createdAt === 'string')
    .filter((n) => !m || (day(n.createdAt) >= m[0] && day(n.createdAt) <= m[1]))
    .filter((n) => !merged || (n.mergedAt && day(n.mergedAt) >= merged[0] && day(n.mergedAt) <= merged[1]))
    .filter((n) => !before || Date.parse(n.createdAt) < Date.parse(before))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const cursor = typeof vars.after === 'string' ? /cursor:(\d+)/.exec(vars.after) : null;
  const offset = cursor ? Number(cursor[1]) : 0;
  const first = Math.max(1, Number(vars.first) || 25);
  const hasNextPage = offset + first < list.length;
  return {
    data: {
      rateLimit: FIXTURE_RATE,
      search: {
        issueCount: list.length,
        pageInfo: { hasNextPage, endCursor: hasNextPage ? `cursor:${offset + first}` : null },
        nodes: list.slice(offset, offset + first),
      },
    },
  };
}

/** One month (or the period's piece of it) of the year a fixture sample is cut from. */
export interface FixtureMonth {
  /** local YYYY-MM-DD, inclusive */
  from: string;
  to: string;
  commits: number;
  restricted: number;
  opened: number;
  merged: number;
  topRepos: { name: string; isPrivate: boolean; commits: number }[];
}

const dayNum = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000;

/** Share of month m that lies inside a..b (0..1). */
function overlap(m: { from: string; to: string }, a: string, b: string): number {
  const s = Math.max(dayNum(m.from), dayNum(a));
  const e = Math.min(dayNum(m.to), dayNum(b));
  return e < s ? 0 : (e - s + 1) / (dayNum(m.to) - dayNum(m.from) + 1);
}

/** Sum of `get` over the table, restricted to a..b (partial months scaled by days). */
export function sumMonths(months: FixtureMonth[], a: string, b: string, get: (m: FixtureMonth) => number): number {
  return Math.round(months.reduce((s, m) => s + get(m) * overlap(m, a, b), 0));
}

/** Share of the whole table's span that lies inside a..b. */
function spanShare(months: FixtureMonth[], a: string, b: string): number {
  if (!months.length) return 1;
  return overlap({ from: months[0].from, to: months[months.length - 1].to }, a, b);
}

const localDay = (iso: unknown) => formatLocalDate(new Date(String(iso)));
/** The day a contributionsCollection from/to names: GitHub keeps only its UTC date. */
const utcDay = (iso: unknown) => new Date(String(iso)).toISOString().slice(0, 10);

/** First "A..B" after `qualifier` as local days, inclusive. A and B are dates or instants. */
function rangeDays(q: unknown, qualifier = ''): [string, string] | null {
  const m = new RegExp(`${qualifier}(\\d{4}-\\d{2}-\\d{2}(?:T[\\d:]+Z)?)\\.\\.(\\d{4}-\\d{2}-\\d{2}(?:T[\\d:]+Z)?)`).exec(String(q ?? ''));
  if (!m) return null;
  const day = (s: string) => (s.includes('T') ? localDay(s) : s);
  return [day(m[1]), day(m[2])];
}

/** Make a GraphQL fixture body answer for the requested dates. Unknown ops pass through. */
export function periodAware(op: string, body: unknown, vars: Record<string, unknown>, months: FixtureMonth[]): unknown {
  if (op === 'MonthlyContributions') {
    const user: Record<string, unknown> = {};
    for (let i = 0; typeof vars[`f${i}`] === 'string'; i++) {
      const a = utcDay(vars[`f${i}`]);
      const b = utcDay(vars[`t${i}`]);
      const best = [...months].sort((x, y) => overlap(y, a, b) - overlap(x, a, b))[0];
      const share = best ? overlap(best, a, b) : 0;
      user[`m${i}`] = {
        totalCommitContributions: sumMonths(months, a, b, (m) => m.commits),
        restrictedContributionsCount: sumMonths(months, a, b, (m) => m.restricted),
        commitContributionsByRepository: (share ? best.topRepos : [])
          .map((r) => ({ contributions: { totalCount: Math.round(r.commits * share) }, repository: { nameWithOwner: r.name, isPrivate: r.isPrivate } }))
          .filter((r) => r.contributions.totalCount > 0),
      };
    }
    return { data: { rateLimit: FIXTURE_RATE, user } };
  }
  if (op === 'MonthlyPrCounts') {
    const data: Record<string, unknown> = { rateLimit: FIXTURE_RATE };
    for (const [k, q] of Object.entries(vars)) {
      const r = rangeDays(q);
      if (!r) continue;
      data[k] = { issueCount: sumMonths(months, r[0], r[1], (m) => (k.startsWith('g') ? m.merged : m.opened)) };
    }
    return { data };
  }
  const out = JSON.parse(JSON.stringify(body ?? null));
  if (op === 'Profile' && out?.data?.user?.contributionsCollection && typeof vars.from === 'string') {
    const a = utcDay(vars.from);
    const b = utcDay(vars.to);
    const share = spanShare(months, a, b);
    const cc = out.data.user.contributionsCollection;
    const cal = cc.contributionCalendar ?? { weeks: [] };
    cal.weeks = (cal.weeks ?? [])
      .map((w: any) => ({ ...w, contributionDays: (w.contributionDays ?? []).filter((d: any) => d.date >= a && d.date <= b) }))
      .filter((w: any) => w.contributionDays.length);
    cal.totalContributions = cal.weeks.reduce((s: number, w: any) => s + w.contributionDays.reduce((t: number, d: any) => t + (d.contributionCount ?? 0), 0), 0);
    cc.contributionCalendar = cal;
    cc.totalCommitContributions = sumMonths(months, a, b, (m) => m.commits);
    cc.restrictedContributionsCount = sumMonths(months, a, b, (m) => m.restricted);
    cc.totalPullRequestContributions = sumMonths(months, a, b, (m) => m.opened);
    for (const k of ['totalPullRequestReviewContributions', 'totalIssueContributions', 'totalRepositoriesWithContributedCommits', 'totalRepositoryContributions']) {
      if (typeof cc[k] === 'number') cc[k] = Math.round(cc[k] * share);
    }
    return out;
  }
  if (op === 'Counts' && out?.data) {
    const r = rangeDays(vars.prsOpened);
    if (!r) return out;
    const share = spanShare(months, r[0], r[1]);
    out.data.prsOpened = { issueCount: sumMonths(months, r[0], r[1], (m) => m.opened) };
    out.data.prsMerged = { issueCount: sumMonths(months, r[0], r[1], (m) => m.merged) };
    for (const k of ['prsClosedUnmerged', 'issuesOpened', 'issuesNotPlanned', 'ignoredClosed']) {
      if (typeof out.data[k]?.issueCount === 'number') out.data[k] = { issueCount: Math.round(out.data[k].issueCount * share) };
    }
    return out;
  }
  return body;
}

const authorDate = (it: any): string => String(it?.commit?.author?.date ?? '');
const landedAt = (it: any): number => Date.parse(String(it?.commit?.committer?.date ?? authorDate(it)));
const newestFirst = (a: any, b: any) => Date.parse(authorDate(b)) - Date.parse(authorDate(a));

/** A search/commits response over `items`: author-date range, newest first. */
export function searchCommitsResponse(items: unknown[], params: Record<string, string | number>): unknown {
  const m = rangeDays(params.q, '\\bauthor-date:');
  const list = (items as any[])
    .filter((it) => it && authorDate(it))
    .filter((it) => !m || (authorDate(it).slice(0, 10) >= m[0] && authorDate(it).slice(0, 10) <= m[1]))
    .sort(newestFirst);
  const perPage = Math.max(1, Number(params.per_page) || 30);
  const page = Math.max(1, Number(params.page) || 1);
  return { total_count: list.length, incomplete_results: false, items: list.slice((page - 1) * perPage, page * perPage) };
}

/** The history ops over the same items. An item may carry `merge: true`, `others: [login]` and `repository.fork`. */
export function commitHistoryResponse(op: string, items: unknown[], vars: Record<string, unknown>): unknown {
  const all = (items as any[]).filter((it) => it && authorDate(it));
  const inRepo = (name: string) => all.filter((it) => it.repository?.full_name === name);
  const within = (list: any[], since: unknown, until: unknown) =>
    list.filter((it) => landedAt(it) >= Date.parse(String(since)) && landedAt(it) <= Date.parse(String(until)) + 999).sort(newestFirst);
  if (op === 'CommitRepos') {
    const names = [...new Set(all.map((it) => String(it.repository?.full_name)))];
    const nodes = names.map((n) => ({ nameWithOwner: n, pushedAt: new Date(Math.max(...inRepo(n).map(landedAt))).toISOString() })).sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
    return { data: { rateLimit: FIXTURE_RATE, user: { id: 'U_1', contributionsCollection: { commitContributionsByRepository: [] }, repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } } } };
  }
  const data: Record<string, unknown> = { rateLimit: FIXTURE_RATE };
  for (let i = 0; typeof vars[`o${i}`] === 'string'; i++) {
    const mine = inRepo(`${vars[`o${i}`]}/${vars[`n${i}`]}`);
    if (op === 'CommitCounts') {
      const n = within(mine, vars.since, vars.until).length;
      const repo = mine[0]?.repository;
      data[`r${i}`] = {
        isPrivate: !!repo?.private,
        isFork: !!repo?.fork,
        defaultBranchRef: { target: { oid: 'head', all: { totalCount: n }, mine: { totalCount: n } } },
      };
      continue;
    }
    if (op === 'RepoPeople') {
      // `others` on an item: people who also committed there
      const others = mine.flatMap((it) => (it.others ?? []) as string[]);
      data[`r${i}`] = { defaultBranchRef: { target: { history: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: others.map((login) => ({ author: { user: { login } } })) } } } };
      data[`p${i}`] = { issueCount: 0, nodes: [] };
      continue;
    }
    const list = within(mine, vars[`s${i}`], vars[`u${i}`]);
    const offset = Number(/(\d+)$/.exec(String(vars[`a${i}`] ?? ''))?.[1] ?? 0);
    const end = offset + (Number(vars.first) || 100);
    data[`r${i}`] = {
      object: {
        history: {
          totalCount: list.length,
          pageInfo: { hasNextPage: end < list.length, endCursor: end < list.length ? `head ${end}` : null },
          nodes: list.slice(offset, end).map((it) => ({
            oid: it.sha,
            url: it.html_url,
            message: it.commit.message,
            author: { date: authorDate(it) },
            parents: { totalCount: it.merge ? 2 : 1 },
          })),
        },
      },
    };
  }
  return { data };
}

function failure(kind: FixtureFailure, what: string): Error {
  switch (kind) {
    case 'rate-limit':
      return new GhRateLimitError(`fixture rate limit (${what})`);
    case 'timeout':
      return new GhCallError('timeout', `fixture timeout (${what})`, undefined, true);
    case 'auth':
      return new GhUnavailableError('not-authenticated', 'fixture');
    case 'not-installed':
      return new GhUnavailableError('not-installed', 'fixture');
    case 'forbidden':
      return new GhCallError('forbidden', `fixture forbidden (${what})`, 403);
    default:
      return new GhCallError('unknown', `fixture error (${what})`);
  }
}

export function createFixtureRunner(source: string | FixtureMap, opts: FixtureRunnerOptions = {}): GhRunner {
  const map: FixtureMap = typeof source === 'string' ? {} : source;
  const dir = typeof source === 'string' ? source : undefined;
  const budget: CallBudgetLike = new CallBudget(opts.maxCalls ?? 60);
  const restCounts = new Map<string, number>();
  let callsMade = 0;
  let lastRateLimit: GhRateLimitInfo | null = null;

  const take = (what: string) => {
    const f = map.fail?.[what];
    if (f === 'auth' || f === 'not-installed') throw failure(f, what);
    if (!budget.tryTake()) throw new GhBudgetExhausted();
    callsMade++;
    if (f) throw failure(f, what);
  };

  const readJson = (file: string): unknown | undefined => {
    if (!existsSync(file)) return undefined;
    return JSON.parse(readFileSync(file, 'utf8'));
  };

  let monthsCache: FixtureMonth[] | null | undefined;
  const monthTable = (): FixtureMonth[] | undefined => {
    if (monthsCache === undefined) {
      const t = dir ? readJson(join(dir, 'months.json')) : map.months;
      monthsCache = Array.isArray(t) ? (t as FixtureMonth[]) : null;
    }
    return monthsCache ?? undefined;
  };

  const commitItems = (): unknown[] | undefined =>
    dir
      ? ([join(dir, 'rest'), join(dir, '..', 'rest')].map((b) => readJson(join(b, 'searchCommits.nodes.json'))).find(Array.isArray) as unknown[] | undefined)
      : map.commitNodes;

  /** Run a fixture body through the real classifier so partial-error handling matches production. */
  const asResult = (body: unknown, kind: 'graphql' | 'rest') => {
    const hasErrors = !!(body && typeof body === 'object' && Array.isArray((body as { errors?: unknown }).errors));
    return classifyGhResult(
      { code: hasErrors ? 1 : 0, stdout: JSON.stringify(body), stderr: '', timedOut: false, overflow: false },
      kind,
    );
  };

  return {
    kind: 'fixtures',
    get callsMade() {
      return callsMade;
    },
    get cacheHits() {
      return 0;
    },
    get lastRateLimit() {
      return lastRateLimit;
    },
    budget,
    setIdentity() {
      /* no-op */
    },
    async version() {
      if (map.fail?.version === 'not-installed') throw new GhUnavailableError('not-installed');
      return map.version ?? 'fixtures';
    },

    async graphql<T>(op: string, _query: string, variables: Record<string, unknown>) {
      take(op);
      const page = pageFromVars(variables);
      let body: unknown;
      const commits = ['CommitRepos', 'CommitCounts', 'CommitHistory', 'RepoPeople'].includes(op) && !map.graphql?.[op] ? commitItems() : undefined;
      const searchable = dir ? readJson(join(dir, `${op}.nodes.json`)) : map.nodes?.[op];
      if (commits) {
        body = commitHistoryResponse(op, commits, variables);
      } else if (Array.isArray(searchable)) {
        body = searchNodesResponse(searchable, variables);
      } else if (dir) {
        body = readJson(join(dir, `${op}.page${page}.json`));
      } else {
        const f = map.graphql?.[op];
        if (typeof f === 'function') body = (f as (v: Record<string, unknown>) => unknown)(variables);
        else if (Array.isArray(f)) body = f[page - 1];
        else body = f;
      }
      const months = monthTable();
      if (months && ['Profile', 'Counts', 'MonthlyContributions', 'MonthlyPrCounts'].includes(op)) body = periodAware(op, body, variables, months);
      if (body === undefined) throw new GhCallError('not-found', `no fixture for GraphQL ${op} page ${page}`, 404);
      const res = asResult(body, 'graphql');
      const rl = (res.body as { data?: { rateLimit?: GhRateLimitInfo } })?.data?.rateLimit;
      if (rl) lastRateLimit = rl;
      opts.logger?.verbose(`fixture graphql ${op} page ${page}`);
      return { data: (res.body as { data: T }).data, warnings: res.warnings };
    },

    async rest<T>(path: string, params: Record<string, string | number> = {}) {
      const clean = path.replace(/^\//, '');
      take(clean);
      const slug = restSlug(clean);
      const n = (restCounts.get(slug) ?? 0) + 1;
      restCounts.set(slug, n);
      let body: unknown;
      const sha = dir ? /^repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]+)$/.exec(clean)?.[1] : undefined;
      const commitNodes = clean === 'search/commits' ? commitItems() : undefined;
      if (commitNodes) {
        body = searchCommitsResponse(commitNodes, params);
      } else if (sha) {
        const found = [join(dir!, 'rest'), join(dir!, '..', 'rest')].map((b) => readJson(join(b, 'commitFiles.json'))).find(Array.isArray) as { sha: string }[] | undefined;
        body = found?.find((c) => c.sha === sha);
      } else if (dir) {
        for (const base of [join(dir, 'rest'), join(dir, '..', 'rest')]) {
          body = readJson(join(base, `${slug}.${n}.json`)) ?? readJson(join(base, `${slug}.json`));
          if (body !== undefined) break;
        }
      } else {
        const entries = Object.entries(map.rest ?? {});
        const hit =
          entries.find(([k]) => k === clean) ??
          entries.find(([k]) => k.endsWith('*') && clean.startsWith(k.slice(0, -1)));
        if (hit) {
          const f = hit[1];
          body = typeof f === 'function' ? (f as (p: Record<string, string | number>, n: number) => unknown)(params, n) : f;
        }
      }
      if (body === undefined) throw new GhCallError('not-found', `no fixture for REST ${clean}`, 404);
      opts.logger?.verbose(`fixture rest ${clean} #${n}`);
      return asResult(body, 'rest').body as T;
    },
  };
}
