/**
 * REST-only path, used when the Profile GraphQL op fails for non-auth reasons
 * (GHES without some fields, policy blocks, GraphQL disabled). No contribution calendar, no
 * months, monthly PRs or commit words (they stay null); lists come from search/issues; top
 * reviewed PRs are enriched via pulls/{n} + /reviews. PRs and commits read 4 windows at 100/page,
 * one page each, to stay under 30 searches a minute.
 */
import type { Coverage } from '../../analytics/models';
import { enrichPrRest, normIssueRestSearch, normPrRestSearch, normRepoRest } from '../normalize';
import { periodMonths, type SampleWindow } from '../range';
import type { GhCounts, GhPullRequest, GhRepoRef, GitHubDataset } from '../types';
import { authoredQ } from './authoredPrs';
import { createCommitsFetcher } from './commits';
import { addWarnings, fmtN, makePagedFetcher, type Fetcher, type FetchCtx } from './core';
import { countQueries } from './counts';
import { issuesQ } from './issues';
import { openListQueries } from './openLists';
import type { ProfileState } from './profile';
import { reviewedQ } from './reviewedPrs';
import { makeWindowedFetcher, monthsReachedBack } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Every GhCounts key: a count REST did not fetch would otherwise read as a fake zero. */
const REST_COUNT_KEYS: (keyof GhCounts)[] = [
  'prsOpened',
  'prsMerged',
  'prsClosedUnmerged',
  'prsReviewed',
  'issuesOpened',
  'issuesNotPlanned',
  'ignoredClosed',
  'pendingRequests',
];

/** search/issues helper: strips the `sort:` qualifier into REST params. */
function searchParams(q: string, perPage: number, page: number): Record<string, string | number> {
  const m = /\s*sort:(\w+)-(asc|desc)\s*/.exec(q);
  const params: Record<string, string | number> = { q: q.replace(/\s*sort:\w+-(asc|desc)\s*/, ' ').trim(), per_page: perPage, page };
  if (m) {
    params.sort = m[1];
    params.order = m[2];
  }
  return params;
}

function createRestCountsFetcher(ctx: FetchCtx): Fetcher {
  const qs = countQueries(ctx.login, ctx.range);
  const partial: GhCounts = {};
  let i = 0;
  const f: Fetcher = {
    id: 'counts',
    priority: 2,
    minCalls: REST_COUNT_KEYS.length,
    maxCalls: REST_COUNT_KEYS.length,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (i >= REST_COUNT_KEYS.length) {
        f.done = true;
        return;
      }
      const key = REST_COUNT_KEYS[i];
      f.calls++;
      const body = await ctx.runner.rest<any>('search/issues', { q: qs[key], per_page: 1 });
      if (typeof body?.total_count === 'number' && body.incomplete_results !== true) partial[key] = body.total_count;
      i++;
      if (i >= REST_COUNT_KEYS.length) {
        f.done = true;
        f.ok = true;
        // Set only once every count is in: a missing count must not read as zero.
        ctx.ds.counts = partial;
      }
    },
    estimateRemaining: () => (f.done ? 0 : REST_COUNT_KEYS.length - i),
    progress: () => (f.ok ? 'counts ✓' : `counts ${f.failed ? '✗' : '–'}`),
  };
  return f;
}

function restPrList(
  ctx: FetchCtx,
  cfg: { id: string; label: string; priority: number; q: string; maxCalls: number; set(items: GhPullRequest[], total?: number): void },
): Fetcher & { coverage(): Coverage } {
  const months = periodMonths(ctx.range);
  let read = 0;
  let total: number | null = null;
  let exhausted = false;
  let oldest: string | undefined;
  const f = makePagedFetcher<GhPullRequest>({
    id: cfg.id,
    label: cfg.label,
    priority: cfg.priority,
    minCalls: 1,
    maxCalls: cfg.maxCalls,
    pageSize: 100,
    cap: 100 * cfg.maxCalls,
    async fetchPage(after) {
      const page = after ? Number(after) : 1;
      const body = await ctx.runner.rest<any>('search/issues', searchParams(cfg.q, 100, page));
      const items: any[] = Array.isArray(body?.items) ? body.items : [];
      const t = body?.incomplete_results === true ? undefined : typeof body?.total_count === 'number' ? body.total_count : undefined;
      total = t ?? null;
      const prs = items.filter((it) => it?.pull_request).map((it) => normPrRestSearch(it));
      for (const pr of prs) {
        const at = pr.updatedAt ?? pr.createdAt;
        if (at && (!oldest || at < oldest)) oldest = at;
      }
      const hasNext = items.length === 100 && (t ?? 0) > page * 100;
      if (!hasNext) exhausted = true;
      return { items: prs, total: t, hasNext, endCursor: String(page + 1) };
    },
    commit(items, t) {
      read = items.length;
      cfg.set(items, t);
    },
  });
  return Object.assign(f, {
    coverage(): Coverage {
      const complete = f.ok && exhausted && total !== null && read >= total;
      return { read, total, monthsRead: complete ? months.length : monthsReachedBack(months, oldest), monthsTotal: months.length, complete };
    },
  });
}

/** Authored PRs over the REST windows: search/issues, 100/page, one page per window. */
function createRestAuthoredPrsFetcher(ctx: FetchCtx, windows: SampleWindow[]): Fetcher {
  return makeWindowedFetcher<GhPullRequest>({
    id: 'authoredPrs',
    label: 'PRs',
    priority: 4,
    windows,
    monthsTotal: periodMonths(ctx.range).length,
    minWindows: 4,
    maxCalls: windows.length,
    maxPagesPerWindow: 1,
    pageSize: 100,
    async fetchPage(w) {
      const body = await ctx.runner.rest<any>('search/issues', searchParams(authoredQ(ctx.login, w), 100, 1));
      const items: any[] = Array.isArray(body?.items) ? body.items : [];
      const total = body?.incomplete_results === true ? null : typeof body?.total_count === 'number' ? body.total_count : undefined;
      const hasNext = items.length >= 100 && (typeof total !== 'number' || total > 100);
      return { items: items.filter((it) => it?.pull_request).map((it) => normPrRestSearch(it)), total, hasNext, endCursor: hasNext ? '2' : null };
    },
    key: (pr) => pr.url,
    sortKey: (pr) => pr.createdAt,
    commit(items, total) {
      ctx.ds.authoredPrs = items;
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, authoredPrs: total ?? undefined };
    },
    warn: (m) => addWarnings(ctx, [m]),
  });
}

function createRestOpenListsFetcher(ctx: FetchCtx): Fetcher {
  const qs = openListQueries(ctx.login);
  const jobs: ['openAuthoredPrs' | 'pendingReviewRequests', string][] = [
    ['openAuthoredPrs', qs.qOpen],
    ['pendingReviewRequests', qs.qPending],
  ];
  let i = 0;
  const f: Fetcher = {
    id: 'openLists',
    priority: 5,
    minCalls: 2,
    maxCalls: 2,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (i >= jobs.length) {
        f.done = true;
        return;
      }
      const [key, q] = jobs[i];
      f.calls++;
      const body = await ctx.runner.rest<any>('search/issues', searchParams(q, 30, 1));
      const items: any[] = Array.isArray(body?.items) ? body.items : [];
      ctx.ds[key] = items.filter((it) => it?.pull_request).map((it) => normPrRestSearch(it));
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, [key]: body?.total_count };
      f.ok = true;
      i++;
      if (i >= jobs.length) f.done = true;
    },
    estimateRemaining: () => (f.done ? 0 : jobs.length - i),
    progress: () => (f.ok ? 'open ✓' : `open ${f.failed ? '✗' : '–'}`),
  };
  return f;
}

function createRestReposFetcher(ctx: FetchCtx, state: ProfileState): Fetcher {
  const self = ctx.login.toLowerCase() === ctx.viewer.toLowerCase();
  state.reposHasNext = true;
  return makePagedFetcher({
    id: 'repos',
    label: 'repos',
    priority: 1,
    minCalls: 1,
    maxCalls: 2,
    pageSize: 100,
    cap: 200,
    async fetchPage(after) {
      const page = after ? Number(after) : 1;
      const body = self
        ? await ctx.runner.rest<any[]>('user/repos', { affiliation: 'owner', sort: 'pushed', per_page: 100, page })
        : await ctx.runner.rest<any[]>(`users/${ctx.login}/repos`, { type: 'owner', sort: 'pushed', per_page: 100, page });
      const items = (Array.isArray(body) ? body : []).map(normRepoRest).filter((r) => !r.isFork);
      const hasNext = Array.isArray(body) && body.length === 100;
      state.reposHasNext = hasNext;
      return { items, hasNext, endCursor: String(page + 1) };
    },
    commit(items) {
      ctx.ds.repos = [...items];
    },
  });
}

function createRestIssuesFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher({
    id: 'issues',
    label: 'issues',
    priority: 7,
    minCalls: 1,
    maxCalls: 1,
    pageSize: 100,
    cap: 100,
    async fetchPage() {
      const body = await ctx.runner.rest<any>('search/issues', searchParams(issuesQ(ctx.login, ctx.range), 100, 1));
      const items: any[] = Array.isArray(body?.items) ? body.items : [];
      return {
        items: items.filter((it) => !it?.pull_request).map((it) => normIssueRestSearch(it)),
        total: body?.total_count,
        hasNext: false,
        endCursor: null,
      };
    },
    commit(items, total) {
      ctx.ds.issues = [...items];
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, issues: total };
    },
  });
}

/** Enrich the K most recent reviewed PRs with size/merged_by and reviews (2 calls each). */
function createRestEnrichFetcher(ctx: FetchCtx, k = 12): Fetcher {
  let queue: { pr: GhPullRequest; pull?: any; phase: 0 | 1 }[] | null = null;
  let consecutiveFailures = 0;
  let enriched = 0;
  const init = () => {
    if (queue || !ctx.ds.reviewedPrs) return;
    queue = [...ctx.ds.reviewedPrs]
      .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt))
      .slice(0, k)
      .map((pr) => ({ pr, phase: 0 as const }));
  };
  const f: Fetcher = {
    id: 'reviewEnrich',
    priority: 10,
    minCalls: 0,
    maxCalls: k * 2,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      init();
      const job = queue?.[0];
      if (!job) {
        f.done = !!queue;
        return;
      }
      f.calls++;
      const base = `repos/${job.pr.repo.name}/pulls/${job.pr.number}`;
      try {
        if (job.phase === 0) {
          job.pull = await ctx.runner.rest<any>(base);
          job.phase = 1;
        } else {
          const reviews = await ctx.runner.rest<any[]>(`${base}/reviews`, { per_page: 100 });
          queue!.shift();
          const next = enrichPrRest(job.pr, job.pull, reviews);
          ctx.ds.reviewedPrs = (ctx.ds.reviewedPrs ?? []).map((p) => (p.url === job.pr.url ? next : p));
          enriched++;
        }
        consecutiveFailures = 0;
        f.ok = true;
      } catch (e) {
        queue!.shift();
        consecutiveFailures++;
        if (consecutiveFailures >= 2) throw e;
      }
      if (!queue!.length) f.done = true;
    },
    estimateRemaining() {
      init();
      if (f.done || !queue) return 0;
      return queue.reduce((n, j) => n + (j.phase === 0 ? 2 : 1), 0);
    },
    progress: () => (f.ok ? `enriched ${fmtN(enriched)} ✓` : `enriched ${f.failed ? '✗' : '–'}`),
  };
  return f;
}

/** Fill in repo visibility for REST search results from sources that know it. */
export function resolveRestPrivacy(ds: GitHubDataset): void {
  const known = new Map<string, boolean>();
  for (const r of ds.repos ?? []) known.set(r.name.toLowerCase(), r.isPrivate);
  for (const c of ds.commits ?? []) known.set(c.repo.name.toLowerCase(), (known.get(c.repo.name.toLowerCase()) ?? false) || c.repo.isPrivate);
  for (const p of ds.reviewedPrs ?? []) if (!p.repo.privacyUnknown) known.set(p.repo.name.toLowerCase(), p.repo.isPrivate);
  const fix = (list: { repo: GhRepoRef }[] | null) => {
    for (const item of list ?? []) {
      if (!item.repo.privacyUnknown) continue;
      const k = known.get(item.repo.name.toLowerCase());
      if (k !== undefined) item.repo = { ...item.repo, isPrivate: k, privacyUnknown: undefined };
    }
  };
  fix(ds.authoredPrs);
  fix(ds.reviewedPrs);
  fix(ds.openAuthoredPrs);
  fix(ds.pendingReviewRequests);
  fix(ds.issues);
}

export function createRestFetchers(ctx: FetchCtx, windows: SampleWindow[], profile: ProfileState): Fetcher[] {
  return [
    createRestReposFetcher(ctx, profile),
    createRestCountsFetcher(ctx),
    restPrList(ctx, {
      id: 'reviewedPrs',
      label: 'reviews',
      priority: 3,
      q: reviewedQ(ctx.login, ctx.range),
      maxCalls: 2,
      set(items, total) {
        // keep enrichment done so far
        const prev = new Map((ctx.ds.reviewedPrs ?? []).map((p) => [p.url, p]));
        ctx.ds.reviewedPrs = items.map((p) => prev.get(p.url) ?? p);
        ctx.ds.totalsReported = { ...ctx.ds.totalsReported, reviewedPrs: total };
      },
    }),
    createRestAuthoredPrsFetcher(ctx, windows),
    createRestOpenListsFetcher(ctx),
    createCommitsFetcher(ctx, { windows, maxPagesPerWindow: 1, maxCalls: windows.length }),
    createRestIssuesFetcher(ctx),
    createRestEnrichFetcher(ctx),
  ];
}
