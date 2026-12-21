/**
 * REST fallback only: commits via search/commits, one search per sampling window, 100 per page.
 * Commit search only indexes default branches, and not every commit on them, so GraphQL mode reads
 * git history instead (commitHistory.ts).
 */
import { normCommitRest } from '../normalize';
import { periodMonths, qRange, sampleWindows, type SampleWindow } from '../range';
import type { GhCommit } from '../types';
import { addWarnings, type FetchCtx } from './core';
import { makeWindowedFetcher, type WindowedFetcher } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function commitQuery(login: string, w: { from: Date; to: Date }): string {
  return `author:${login} author-date:${qRange(w)} merge:false`;
}

/** total_count, or null when GitHub flags the search as incomplete. */
export function searchTotal(body: any): number | null | undefined {
  if (body?.incomplete_results === true) return null;
  return typeof body?.total_count === 'number' ? body.total_count : undefined;
}

export interface CommitsFetcherOptions {
  priority?: number;
  windows?: SampleWindow[];
  /** default 2 */
  maxPagesPerWindow?: number;
  /** default 22 */
  maxCalls?: number;
}

export function createCommitsFetcher(ctx: FetchCtx, opts: CommitsFetcherOptions = {}): WindowedFetcher {
  const PER_PAGE = 100;
  const f = makeWindowedFetcher<GhCommit>({
    id: 'commits',
    label: 'commits',
    priority: opts.priority ?? 5,
    windows: opts.windows ?? sampleWindows(ctx.range),
    monthsTotal: periodMonths(ctx.range).length,
    minWindows: 4,
    maxCalls: opts.maxCalls ?? 22,
    maxPagesPerWindow: opts.maxPagesPerWindow ?? 2,
    pageSize: PER_PAGE,
    async fetchPage(w, cursor) {
      const page = cursor ? Number(cursor) : 1;
      const body = await ctx.runner.rest<any>('search/commits', {
        q: commitQuery(ctx.login, w),
        sort: 'author-date',
        order: 'desc',
        per_page: PER_PAGE,
        page,
      });
      const raw: any[] = Array.isArray(body?.items) ? body.items : [];
      const total = searchTotal(body);
      const items = raw.map(normCommitRest).filter((c): c is GhCommit => !!c);
      const hasNext = raw.length >= PER_PAGE && (typeof total !== 'number' || total > page * PER_PAGE);
      return { items, total, hasNext, endCursor: hasNext ? String(page + 1) : null };
    },
    key: (c) => c.sha,
    sortKey: (c) => {
      const t = Date.parse(c.authoredAt);
      return Number.isFinite(t) ? new Date(t).toISOString() : '';
    },
    commit(items, total) {
      ctx.ds.commits = items;
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, commits: total ?? undefined };
    },
    warn: (m) => addWarnings(ctx, [m]),
  });
  const { coverage } = f;
  // The index leaves commits out, so even a search read to its end is not every commit.
  f.coverage = () => {
    const c = coverage();
    return c.complete ? { ...c, total: null, complete: false } : c;
  };
  return f;
}
