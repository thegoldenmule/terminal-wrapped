/** MyComments op: user.issueComments newest first; stops once a page reaches past the range start. */
import { normCommentGql } from '../normalize';
import { inRange } from '../range';
import { MY_COMMENTS_QUERY } from '../queries';
import type { GhComment } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function createCommentsFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher<GhComment>({
    id: 'comments',
    label: 'comments',
    priority: 8,
    minCalls: 1,
    maxCalls: 3,
    pageSize: 100,
    cap: 300,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('MyComments', MY_COMMENTS_QUERY, { login: ctx.login, after });
      addWarnings(ctx, warnings);
      const conn = data?.user?.issueComments;
      const nodes: any[] = (conn?.nodes ?? []).filter(Boolean);
      const fromMs = ctx.range.from.getTime();
      const reachedStart = nodes.some((n) => Date.parse(n.updatedAt ?? n.createdAt) < fromMs);
      return {
        items: nodes.filter((n) => inRange(n.createdAt, ctx.range)).map(normCommentGql),
        hasNext: !!conn?.pageInfo?.hasNextPage,
        endCursor: conn?.pageInfo?.endCursor ?? null,
        stop: reachedStart,
      };
    },
    commit(items) {
      const extra = (ctx.ds.comments ?? []).filter((c) => c.kind !== 'issue');
      ctx.ds.comments = [...items, ...extra];
    },
  });
}
