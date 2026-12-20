/** AuthoredIssues op (50/page, cap 100). */
import { normIssueGql } from '../normalize';
import { qRange } from '../range';
import { AUTHORED_ISSUES_QUERY } from '../queries';
import type { GhIssue } from '../types';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const issuesQ = (login: string, range: { from: Date; to: Date }) => `is:issue author:${login} created:${qRange(range)}`;

export function createIssuesFetcher(ctx: FetchCtx): Fetcher {
  return makePagedFetcher<GhIssue>({
    id: 'issues',
    label: 'issues',
    priority: 7,
    minCalls: 1,
    maxCalls: 2,
    pageSize: 50,
    cap: 100,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('AuthoredIssues', AUTHORED_ISSUES_QUERY, {
        q: issuesQ(ctx.login, ctx.range),
        after,
      });
      addWarnings(ctx, warnings);
      const s = data?.search;
      return {
        items: (s?.nodes ?? []).filter((n: any) => n && n.number).map(normIssueGql),
        total: s?.issueCount,
        hasNext: !!s?.pageInfo?.hasNextPage,
        endCursor: s?.pageInfo?.endCursor ?? null,
      };
    },
    commit(items, total) {
      ctx.ds.issues = [...items];
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, issues: total };
    },
  });
}
