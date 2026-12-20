/** OpenLists op: your stale open PRs + review requests still waiting on you. */
import { normPrGql } from '../normalize';
import { OPEN_LISTS_QUERY } from '../queries';
import { addWarnings, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function openListQueries(login: string) {
  return {
    qOpen: `is:pr is:open author:${login} sort:created-asc`,
    qPending: `is:pr is:open user-review-requested:${login} sort:created-asc`,
  };
}

export function createOpenListsFetcher(ctx: FetchCtx): Fetcher {
  return makeSingleFetcher({
    id: 'openLists',
    label: 'open',
    priority: 3,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<any>('OpenLists', OPEN_LISTS_QUERY, openListQueries(ctx.login));
      addWarnings(ctx, warnings);
      const norm = (s: any) => (s?.nodes ?? []).filter((n: any) => n && n.number).map((n: any) => normPrGql(n, ctx.login));
      ctx.ds.openAuthoredPrs = norm(data?.openAuthored);
      ctx.ds.pendingReviewRequests = norm(data?.pending);
      ctx.ds.totalsReported = {
        ...ctx.ds.totalsReported,
        openAuthoredPrs: data?.openAuthored?.issueCount,
        pendingReviewRequests: data?.pending?.issueCount,
      };
    },
    detail: () => `${ctx.ds.openAuthoredPrs?.length ?? 0}+${ctx.ds.pendingReviewRequests?.length ?? 0}`,
  });
}
