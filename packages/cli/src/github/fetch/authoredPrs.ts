/** AuthoredPrs op: your PRs in range with size, reviews, CI rollup, force pushes and revert xrefs. */
import { normPrGql } from '../normalize';
import { qRange } from '../range';
import { AUTHORED_PRS_QUERY } from '../queries';
import type { GhPullRequest } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const authoredQ = (login: string, range: { from: Date; to: Date }) =>
  `is:pr author:${login} created:${qRange(range)} sort:created-desc`;

export function createAuthoredPrsFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher<GhPullRequest>({
    id: 'authoredPrs',
    label: 'PRs',
    priority: 4,
    minCalls: 2,
    maxCalls: 8,
    pageSize: 25,
    cap: 200,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('AuthoredPrs', AUTHORED_PRS_QUERY, {
        q: authoredQ(ctx.login, ctx.range),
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
      ctx.ds.authoredPrs = [...items];
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, authoredPrs: total };
    },
  });
}
