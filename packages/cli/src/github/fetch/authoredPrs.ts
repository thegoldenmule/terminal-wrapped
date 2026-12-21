/**
 * AuthoredPrs op: your PRs in the period with size, reviews, CI rollup, force pushes and revert
 * xrefs. One search per sampling window (calendar month), 30 per page, paged by pageInfo.
 */
import { normPrGql } from '../normalize';
import { periodMonths, qFrom, qRange, sampleWindows, type SampleWindow } from '../range';
import { AUTHORED_PRS_QUERY } from '../queries';
import { GhCallError } from '../runner/errors';
import type { GhPullRequest } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';
import { makeWindowedFetcher, type WindowedFetcher } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const authoredQ = (login: string, range: { from: Date; to: Date }) =>
  `is:pr author:${login} created:${qRange(range)} sort:created-desc`;

/** Merged in the period, opened before it. */
export const carriedQ = (login: string, range: { from: Date; to: Date }) =>
  `is:pr author:${login} is:merged merged:${qRange(range)} created:<${qFrom(range)} sort:created-desc`;

export const PR_PAGE = 30;
export const PR_SMALL_PAGE = 15;

export function createAuthoredPrsFetcher(ctx: FetchCtx, windows: SampleWindow[] = sampleWindows(ctx.range)): WindowedFetcher {
  return makeWindowedFetcher<GhPullRequest>({
    id: 'authoredPrs',
    label: 'PRs',
    priority: 4,
    windows,
    monthsTotal: periodMonths(ctx.range).length,
    minWindows: 4,
    maxCalls: Number.MAX_SAFE_INTEGER,
    maxPagesPerWindow: Number.MAX_SAFE_INTEGER,
    parallel: 3,
    pageSize: PR_PAGE,
    smallPageSize: PR_SMALL_PAGE,
    async fetchPage(w, after, first) {
      const { data, warnings, cut } = await ctx.runner.graphql<any>('AuthoredPrs', AUTHORED_PRS_QUERY, {
        q: authoredQ(ctx.login, w),
        first,
        after,
      });
      // A pull request whose reviews did not arrive would read as one nobody reviewed.
      if (cut) throw new GhCallError('graphql', warnings[0] ?? 'incomplete answer', undefined, true);
      addWarnings(ctx, warnings);
      const s = data?.search;
      const nodes: any[] = Array.isArray(s?.nodes) ? s.nodes : [];
      return {
        items: nodes.filter((n: any) => n && n.number).map((n: any) => normPrGql(n, ctx.login)),
        total: typeof s?.issueCount === 'number' ? s.issueCount : undefined,
        hasNext: !!s?.pageInfo?.hasNextPage,
        endCursor: s?.pageInfo?.endCursor ?? null,
        returned: nodes.length,
      };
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

/** Your PRs that were already open when the period began and were merged in it. Usually one short page. */
export function createCarriedPrsFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher<GhPullRequest>({
    id: 'carriedPrs',
    label: 'older PRs',
    priority: 7,
    minCalls: 1,
    maxCalls: 4,
    pageSize: PR_PAGE,
    cap: 4 * PR_PAGE,
    async fetchPage(after) {
      const { data, warnings, cut } = await ctx.runner.graphql<any>('AuthoredPrs', AUTHORED_PRS_QUERY, { q: carriedQ(ctx.login, ctx.range), first: PR_PAGE, after });
      if (cut) throw new GhCallError('graphql', warnings[0] ?? 'incomplete answer', undefined, true);
      addWarnings(ctx, warnings);
      const s = data?.search;
      const items: GhPullRequest[] = (s?.nodes ?? []).filter((n: any) => n && n.number).map((n: any) => normPrGql(n, ctx.login));
      return { items, total: s?.issueCount, hasNext: !!s?.pageInfo?.hasNextPage, endCursor: s?.pageInfo?.endCursor ?? null };
    },
    commit(items, total) {
      ctx.ds.carriedPrs = [...items];
      ctx.ds.carriedPrsComplete = typeof total === 'number' && items.length >= total;
    },
  });
}
