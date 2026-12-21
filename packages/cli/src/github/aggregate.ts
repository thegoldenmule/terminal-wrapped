/**
 * Exact totals and the contribution calendar. A total nobody reported for the period is null:
 * counting a sampled list would state a guess as a fact.
 */
import type { GitHubStats } from '../analytics/models';
import type { DetectorContext, GitHubDataset } from './types';

export function aggregate(ds: GitHubDataset, ctx: DetectorContext): Pick<GitHubStats, 'totals' | 'calendar'> {
  const c = ds.contributions;
  const n = ds.counts;
  const { from, to } = ctx.period;
  return {
    totals: {
      contributions: c?.total ?? null,
      commits: c?.commits ?? null,
      // No fallback to the contributions counts: they leave out what GitHub won't name (private repos).
      prsOpened: n?.prsOpened ?? null,
      prsMerged: n?.prsMerged ?? null,
      prsClosedUnmerged: n?.prsClosedUnmerged ?? null,
      reviewsGiven: c && !c.restricted ? c.reviews : null,
      issuesOpened: n?.issuesOpened ?? null,
      restrictedContributions: c?.restricted ?? null,
    },
    calendar: (c?.calendar ?? []).filter((d) => d.date >= from && d.date <= to).map(({ date, count }) => ({ date, count })),
  };
}
