/** MyComments op: user.issueComments newest first, 100/page; stops once a page reaches past the period start. */
import type { Coverage } from '../../analytics/models';
import { normCommentGql } from '../normalize';
import { inRange, periodMonths } from '../range';
import { MY_COMMENTS_QUERY } from '../queries';
import type { GhComment } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';
import { monthsReachedBack } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function createCommentsFetcher(ctx: FetchCtx): Fetcher & { coverage(): Coverage } {
  const months = periodMonths(ctx.range);
  let readCount = 0;
  let reachedEnd = false;
  let oldest: string | undefined;
  const f = makePagedFetcher<GhComment>({
    id: 'comments',
    label: 'comments',
    priority: 9,
    minCalls: 1,
    maxCalls: 2,
    pageSize: 100,
    cap: 200,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('MyComments', MY_COMMENTS_QUERY, { login: ctx.login, after });
      addWarnings(ctx, warnings);
      const conn = data?.user?.issueComments;
      const nodes: any[] = (conn?.nodes ?? []).filter(Boolean);
      const fromMs = ctx.range.from.getTime();
      const reachedStart = nodes.some((n) => Date.parse(n.updatedAt ?? n.createdAt) < fromMs);
      for (const n of nodes) {
        const at = n.updatedAt ?? n.createdAt;
        if (typeof at === 'string' && (!oldest || at < oldest)) oldest = at;
      }
      const hasNext = !!conn?.pageInfo?.hasNextPage;
      if (reachedStart || !hasNext) reachedEnd = true;
      return {
        items: nodes.filter((n) => inRange(n.createdAt, ctx.range)).map(normCommentGql),
        hasNext,
        endCursor: conn?.pageInfo?.endCursor ?? null,
        stop: reachedStart,
      };
    },
    commit(items) {
      readCount = items.length;
      const extra = (ctx.ds.comments ?? []).filter((c) => c.kind !== 'issue');
      ctx.ds.comments = [...items, ...extra];
    },
  });
  return Object.assign(f, {
    coverage(): Coverage {
      // issueComments has no per-period total: it is known only once the list reached the period start.
      const complete = f.ok && reachedEnd;
      return {
        read: readCount,
        total: complete ? readCount : null,
        monthsRead: complete ? months.length : monthsReachedBack(months, oldest),
        monthsTotal: months.length,
        complete,
      };
    },
  });
}
