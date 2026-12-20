/** Counts op: aliased search issueCounts (exact totals for the year). */
import { qRange, ymd } from '../range';
import { COUNTS_QUERY, COUNT_KEYS, type CountKey } from '../queries';
import type { GhCounts } from '../types';
import { addWarnings, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

export function countQueries(login: string, range: { from: Date; to: Date }): Record<CountKey, string> {
  const R = qRange(range);
  const FROM = ymd(range.from);
  return {
    prsOpened: `is:pr author:${login} created:${R}`,
    prsMerged: `is:pr author:${login} is:merged merged:${R}`,
    prsClosedUnmerged: `is:pr author:${login} is:closed is:unmerged closed:${R}`,
    prsReviewed: `is:pr reviewed-by:${login} -author:${login} updated:>=${FROM}`,
    issuesOpened: `is:issue author:${login} created:${R}`,
    issuesNotPlanned: `is:issue author:${login} reason:"not planned" closed:${R}`,
    ignoredClosed: `is:pr is:closed user-review-requested:${login} closed:${R}`,
    revertPrs: `is:pr author:${login} in:title revert created:${R}`,
    pendingRequests: `is:pr is:open user-review-requested:${login}`,
  };
}

export function createCountsFetcher(ctx: FetchCtx): Fetcher {
  return makeSingleFetcher({
    id: 'counts',
    label: 'counts',
    priority: 2,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<Record<string, { issueCount?: number } | null>>(
        'Counts',
        COUNTS_QUERY,
        countQueries(ctx.login, ctx.range),
      );
      addWarnings(ctx, warnings);
      const counts = {} as GhCounts;
      for (const k of COUNT_KEYS) counts[k] = Number(data?.[k]?.issueCount ?? 0) || 0;
      ctx.ds.counts = counts;
    },
  });
}
