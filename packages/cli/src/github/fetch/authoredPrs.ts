/**
 * AuthoredPrs op: your PRs in the period with size, reviews, CI rollup, force pushes and revert
 * xrefs. One search per sampling window (calendar month), 50 per page, paged by pageInfo.
 */
import { normPrGql } from '../normalize';
import { periodMonths, qRange, sampleWindows, type SampleWindow } from '../range';
import { AUTHORED_PRS_QUERY } from '../queries';
import type { GhPullRequest } from '../types';
import { addWarnings, type FetchCtx } from './core';
import { makeWindowedFetcher, type WindowedFetcher } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const authoredQ = (login: string, range: { from: Date; to: Date }) =>
  `is:pr author:${login} created:${qRange(range)} sort:created-desc`;

export const PR_PAGE = 50;
export const PR_SMALL_PAGE = 25;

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
      const { data, warnings } = await ctx.runner.graphql<any>('AuthoredPrs', AUTHORED_PRS_QUERY, {
        q: authoredQ(ctx.login, w),
        first,
        after,
      });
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
