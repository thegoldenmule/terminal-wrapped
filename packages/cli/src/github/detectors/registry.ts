/** Detector registry + runner (per-detector try/catch: one broken detector never breaks the run). */
import type { Logger } from '../../util/logger';
import type { DetectorContext, DetectorDef, ShameDraft, GitHubDataset } from '../types';
import { adminMerges, ciBabysitter, terminalApprovals } from './shell';
import { ghostedIssues, rejectedIssues } from './issues';
import {
  changesRequested,
  cowboyMerge,
  draftForever,
  forcePushes,
  fridayMerges,
  leftToDie,
  mergedRed,
  redPrRate,
  reverted,
  selfRevert,
  stalePrs,
} from './prs';
import { abandonedNewRepos, ghostTowns } from './repos';
import { approvedThenReverted, botBabysitter, ignoredReviews, lgtmHuge, rubberStamp } from './reviews';
import { aiCoauthor, commitCrimes, concessions, fixSpiral, lateNight, temper, typos } from './text';

const D = (
  id: DetectorDef['id'],
  run: DetectorDef['run'],
  needs: DetectorDef['needs'],
  anyOf?: DetectorDef['anyOf'],
  tier: DetectorDef['tier'] = 'default',
): DetectorDef => ({ id, run, needs, anyOf, tier });

export const DETECTORS: DetectorDef[] = [
  D('rubber-stamp', rubberStamp, ['reviewedPrs']),
  D('lgtm-huge', lgtmHuge, ['reviewedPrs']),
  D('approved-then-reverted', approvedThenReverted, ['reviewedPrs']),
  D('bot-babysitter', botBabysitter, ['reviewedPrs']),
  D('ignored-reviews', ignoredReviews, [], ['pendingReviewRequests', 'counts']),
  D('cowboy-merge', cowboyMerge, ['authoredPrs']),
  D('merged-red', mergedRed, ['authoredPrs']),
  D('red-pr-rate', redPrRate, ['authoredPrs']),
  D('changes-requested', changesRequested, ['authoredPrs']),
  D('reverted', reverted, ['authoredPrs']),
  D('self-revert', selfRevert, [], ['commits', 'authoredPrs']),
  D('stale-prs', stalePrs, ['openAuthoredPrs']),
  D('draft-forever', draftForever, ['openAuthoredPrs']),
  D('left-to-die', leftToDie, ['authoredPrs']),
  D('force-pushes', forcePushes, ['authoredPrs']),
  D('friday-merges', fridayMerges, ['authoredPrs']),
  D('ghost-towns', ghostTowns, ['repos']),
  D('abandoned-new-repos', abandonedNewRepos, ['repos']),
  D('commit-crimes', commitCrimes, [], ['commits', 'shell']),
  D('fix-spiral', fixSpiral, [], ['commits', 'shell']),
  D('typos', typos, [], ['commits', 'authoredPrs', 'issues', 'comments', 'reviewedPrs', 'shell']),
  D('temper', temper, [], ['comments', 'reviewedPrs', 'commits', 'shell']),
  D('concessions', concessions, ['comments']),
  D('ai-coauthor', aiCoauthor, [], ['commits', 'commitWords']),
  D('late-night', lateNight, ['commits']),
  D('rejected-issues', rejectedIssues, [], ['issues', 'counts']),
  D('ghosted-issues', ghostedIssues, ['issues']),
  D('admin-merges', adminMerges, ['shell']),
  D('terminal-approvals', terminalApprovals, ['shell']),
  D('ci-babysitter', ciBabysitter, ['shell']),
];

export interface RunDetectorsResult {
  items: ShameDraft[];
  /** detector ids that threw */
  skipped: string[];
  /** detector ids that didn't run for lack of data */
  missingData: string[];
}

export function runDetectors(
  ds: GitHubDataset,
  ctx: DetectorContext,
  opts: { logger?: Logger; detectors?: DetectorDef[] } = {},
): RunDetectorsResult {
  const items: ShameDraft[] = [];
  const skipped: string[] = [];
  const missingData: string[] = [];
  for (const d of opts.detectors ?? DETECTORS) {
    if (d.tier === 'deep' && !ctx.deep) continue;
    const hasAll = d.needs.every((k) => ds[k] !== null && ds[k] !== undefined);
    const hasAny = !d.anyOf || d.anyOf.some((k) => ds[k] !== null && ds[k] !== undefined);
    if (!hasAll || !hasAny) {
      missingData.push(d.id);
      continue;
    }
    try {
      const item = d.run(ds, ctx);
      if (item) items.push(item);
    } catch (e) {
      skipped.push(d.id);
      opts.logger?.verbose(`GitHub: detector ${d.id} failed: ${(e as Error)?.stack ?? e}`);
    }
  }
  return { items, skipped, missingData };
}
