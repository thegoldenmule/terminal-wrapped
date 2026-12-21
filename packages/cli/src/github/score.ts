/** Assembles the ShameReport: ranking, score, persona and the "times you were wrong" tally. */
import type { GitHubShameId, ShameReport } from '../analytics/models';
import { buildPersona } from '../analytics/persona';
import { computeShameScore, rankShame, shameLabel } from '../analytics/shameScore';
import { changeRequestRounds, countSelfReverts } from './detectors/prs';
import type { DetectorContext, GitHubDataset, ShameDraft } from './types';

type TallyParts = Omit<ShameReport['wrongTally'], 'total'>;
const sumTally = (w: TallyParts) => w.reverted + w.selfReverts + w.concessions + w.notPlanned + w.changesRequested;
const zeroTally = (): ShameReport['wrongTally'] => ({
  total: 0, reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0,
});

/** `callbacks` stays empty: buildGitHubStats fills it once the story exists. */
export function scoreGitHub(drafts: ShameDraft[], ds: GitHubDataset, ctx: DetectorContext): ShameReport {
  const count = (id: GitHubShameId) => drafts.find((i) => i.id === id)?.count ?? 0;
  const safe = (f: () => number) => {
    try {
      return f();
    } catch {
      return 0;
    }
  };
  const changesRequested = ds.authoredPrs ? safe(() => changeRequestRounds(ds, ctx).reduce((s, x) => s + x.rounds, 0)) : 0;
  // Only reverts of your own PRs or commits count as being wrong.
  const selfReverts = safe(() => countSelfReverts(ds, ctx));
  const wrong = {
    reverted: count('reverted'),
    selfReverts,
    concessions: count('concessions'),
    notPlanned: count('rejected-issues'),
    changesRequested,
  };
  const items = rankShame(drafts);
  const score = computeShameScore(items);
  const persona = buildPersona(items, score, ctx.period.label);
  // A dismissed case (clean persona) has no tally: "Proven wrong 60 times" under "Suspiciously Clean" contradicts itself.
  const tally = persona.id === 'clean' ? zeroTally() : { total: sumTally(wrong), ...wrong };
  return {
    score,
    scoreLabel: shameLabel(score),
    items,
    persona,
    callbacks: [],
    wrongTally: tally,
  };
}
