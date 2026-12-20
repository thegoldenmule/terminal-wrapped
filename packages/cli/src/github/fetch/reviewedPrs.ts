/** ReviewedPrs op: PRs you reviewed (not yours), with your reviews, request timeline and revert xrefs. */
import { normPrGql } from '../normalize';
import { ymd } from '../range';
import { REVIEWED_PRS_QUERY } from '../queries';
import type { GhPullRequest } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const reviewedQ = (login: string, range: { from: Date }) =>
  `is:pr reviewed-by:${login} -author:${login} updated:>=${ymd(range.from)} sort:updated-desc`;

export function createReviewedPrsFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher<GhPullRequest>({
    id: 'reviewedPrs',
    label: 'reviews',
    priority: 3,
    minCalls: 2,
    maxCalls: 8,
    pageSize: 25,
    cap: 200,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('ReviewedPrs', REVIEWED_PRS_QUERY, {
        q: reviewedQ(ctx.login, ctx.range),
        login: ctx.login,
        first: 25,
        after,
      });
      addWarnings(ctx, warnings);
      const s = data?.search;
      return {
        items: (s?.nodes ?? []).filter((n: any) => n && n.number).map((n: any) => normPrGql(n, ctx.login)),
        total: s?.issueCount,
        hasNext: !!s?.pageInfo?.hasNextPage,
        endCursor: s?.pageInfo?.endCursor ?? null,
      };
    },
    commit(items, total) {
      ctx.ds.reviewedPrs = [...items];
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, reviewedPrs: total };
    },
  });
}
