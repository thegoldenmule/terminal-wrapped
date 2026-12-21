/**
 * Exact totals and the contribution calendar. A total nobody reported for the period is null:
 * counting a sampled list would state a guess as a fact.
 */
import type { GitHubStats } from '../analytics/models';
import { inRange } from './range';
import type { DetectorContext, GitHubDataset } from './types';

export function aggregate(ds: GitHubDataset, ctx: DetectorContext): Pick<GitHubStats, 'totals' | 'calendar'> {
  const c = ds.contributions;
  const n = ds.counts;
  const { from, to } = ctx.period;
  return {
    totals: {
      contributions: c?.total ?? null,
      // Your own commits, as the offenses count them. The contributions count is of something else:
      // no private repos, but merges, and commits since rewritten away.
      commits: ds.commits && ds.coverage.commits.complete ? ds.commits.filter((x) => inRange(x.authoredAt, ctx)).length : null,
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
