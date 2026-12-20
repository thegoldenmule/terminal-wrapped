/** Embarrassment score (shared formula in analytics/shameScore) + the "times you were wrong" tally. */
import type { GitHubStats, ShameItem } from '../analytics/models';
import { computeShameScore, shameLabel, sortShame } from '../analytics/shameScore';
import { changeRequestRounds } from './detectors/prs';
import type { DetectorContext, GitHubDataset } from './types';

/** Weights come from analytics/shameScore DEFAULT_SHAME_WEIGHTS (shared across sources). */
export function scoreGitHub(items: ShameItem[], ds: GitHubDataset, ctx: DetectorContext): GitHubStats['shame'] {
  const count = (id: string) => items.find((i) => i.id === id)?.count ?? 0;
  let changesRequested = 0;
  if (ds.authoredPrs) {
    try {
      changesRequested = changeRequestRounds(ds, ctx).reduce((s, x) => s + x.rounds, 0);
    } catch {
      changesRequested = 0;
    }
  }
  const wrong = {
    reverted: count('reverted'),
    selfReverts: count('self-revert'),
    concessions: count('concessions'),
    notPlanned: count('rejected-issues'),
    changesRequested,
  };
  const score = computeShameScore(items);
  return {
    items: sortShame(items),
    score,
    scoreLabel: shameLabel(score),
    wrongTally: { total: wrong.reverted + wrong.selfReverts + wrong.concessions + wrong.notPlanned + wrong.changesRequested, ...wrong },
  };
}
