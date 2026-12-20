/** ReviewedPrs op: PRs you reviewed (not yours), with your reviews, request timeline and revert xrefs. 25/page. */
import type { Coverage } from '../../analytics/models';
import { normPrGql } from '../normalize';
import { periodMonths, ymd } from '../range';
import { REVIEWED_PRS_QUERY } from '../queries';
import type { GhPullRequest } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';
import { monthsReachedBack } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const reviewedQ = (login: string, range: { from: Date }) =>
  `is:pr reviewed-by:${login} -author:${login} updated:>=${ymd(range.from)} sort:updated-desc`;

export function createReviewedPrsFetcher(ctx: FetchCtx): Fetcher & { coverage(): Coverage } {
  const months = periodMonths(ctx.range);
  let read: GhPullRequest[] = [];
  let total: number | undefined;
  let exhausted = false;
  let oldest: string | undefined;
  const f = makePagedFetcher<GhPullRequest>({
    id: 'reviewedPrs',
    label: 'reviews',
    priority: 6,
    minCalls: 1,
    maxCalls: 5,
    pageSize: 25,
    cap: 125,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('ReviewedPrs', REVIEWED_PRS_QUERY, {
        q: reviewedQ(ctx.login, ctx.range),
        login: ctx.login,
        first: 25,
        after,
      });
      addWarnings(ctx, warnings);
      const s = data?.search;
      const items: GhPullRequest[] = (s?.nodes ?? []).filter((n: any) => n && n.number).map((n: any) => normPrGql(n, ctx.login));
      for (const pr of items) {
        const at = pr.updatedAt ?? pr.createdAt;
        if (at && (!oldest || at < oldest)) oldest = at;
      }
      const hasNext = !!s?.pageInfo?.hasNextPage;
      if (!hasNext) exhausted = true;
      return { items, total: s?.issueCount, hasNext, endCursor: s?.pageInfo?.endCursor ?? null };
    },
    commit(items, t) {
      read = [...items];
      total = t;
      ctx.ds.reviewedPrs = [...items];
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, reviewedPrs: t };
    },
  });
  return Object.assign(f, {
    coverage(): Coverage {
      const t = typeof total === 'number' ? total : null;
      const complete = f.ok && exhausted && t !== null && read.length >= t;
      return {
        read: read.length,
        total: t,
        monthsRead: complete ? months.length : monthsReachedBack(months, oldest),
        monthsTotal: months.length,
        complete,
      };
    },
  });
}
