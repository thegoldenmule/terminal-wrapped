/** Counts op: aliased search issueCounts (exact totals for the year). */
import { qFrom, qRange } from '../range';
import { COUNTS_QUERY, COUNT_KEYS, type CountKey } from '../queries';
import type { GhCounts } from '../types';
import { addWarnings, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

export function countQueries(login: string, range: { from: Date; to: Date }): Record<CountKey, string> {
  const R = qRange(range);
  const FROM = qFrom(range);
  return {
    prsOpened: `is:pr author:${login} created:${R}`,
    prsMerged: `is:pr author:${login} is:merged merged:${R}`,
    prsClosedUnmerged: `is:pr author:${login} is:closed is:unmerged closed:${R}`,
    prsReviewed: `is:pr reviewed-by:${login} -author:${login} updated:>=${FROM}`,
    issuesOpened: `is:issue author:${login} created:${R}`,
    issuesNotPlanned: `is:issue author:${login} reason:"not planned" closed:${R}`,
    // a request can outlive a review (you reviewed, then were asked again): those were not ignored
    ignoredClosed: `is:pr is:closed user-review-requested:${login} -reviewed-by:${login} closed:${R}`,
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
      // A count GitHub did not answer stays absent: it must not read as zero.
      const counts: GhCounts = {};
      for (const k of COUNT_KEYS) {
        const n = data?.[k]?.issueCount;
        if (typeof n === 'number') counts[k] = n;
      }
      ctx.ds.counts = counts;
    },
  });
}
