/**
 * Static copy per charge: share lines and titles. No interpolation anywhere in this file, so every
 * string is safe to publish.
 */
import type { GitHubShameId } from '../../analytics/models';

/** One line per charge for share cards and copied text. */
export const shareCopy: Record<GitHubShameId, string> = {
  'cowboy-merge': 'Approved by me. Merged by me. Admired by me.',
  'force-pushes': 'History is whatever I say it is.',
  'admin-merges': 'Branch protection is for other people.',
  'friday-merges': 'Merged, then closed the laptop.',
  'ghost-towns': "Population: zero. Last push: don't ask.",
  'stale-prs': 'Still open. Still hopeful. One of us is.',
  'draft-forever': 'Almost ready since forever.',
  'left-to-die': 'Opened with hope. Closed without comment.',
  'abandoned-new-repos': 'Big plans. Short attention span.',
  'rubber-stamp': 'Approved faster than humanly readable.',
  'lgtm-huge': 'Huge diff. Zero questions. Must have been perfect.',
  'approved-then-reverted': 'I signed off on it. It got reverted. Great eye.',
  'bot-babysitter': 'The robots thank me for my service.',
  'terminal-approvals': 'Approved from the terminal. Diffs are for browsers.',
  'ignored-reviews': 'They asked for a review. They are still asking.',
  'ghosted-issues': "They replied. I didn't.",
  'merged-red': 'The checks failed. I did not.',
  reverted: 'Shipped it. Unshipped it.',
  'red-pr-rate': 'The pipeline has concerns.',
  'fix-spiral': 'Fix. Fix the fix. Repeat.',
  'ci-babysitter': 'A watched pipeline never passes.',
  'self-revert': 'Measure never. Push twice.',
  concessions: '"Good catch," I said. Repeatedly.',
  'changes-requested': 'Changes were requested. Then requested again.',
  'rejected-issues': 'Thank you for your feedback.',
  'ai-coauthor': 'My commit log has a favourite collaborator. Not a person.',
  'commit-crimes': 'Future me has filed a complaint.',
  typos: 'Spelled wrong. Shipped anyway.',
  temper: 'The caps lock was not an accident.',
  'late-night': 'Nothing good is committed after 2 AM.',
};

/** Static title per charge. `cowboy-merge` has a second variant, NO_WITNESSES_TITLE. */
export const chargeTitle: Record<GitHubShameId, string> = {
  'cowboy-merge': 'Cowboy Merger',
  'force-pushes': 'Force Push Enthusiast',
  'admin-merges': 'Admin Override',
  'friday-merges': 'Friday Deployer',
  'ghost-towns': 'Mayor of Ghost Town',
  'stale-prs': 'PR Graveyard',
  'draft-forever': 'Eternal Drafts',
  'left-to-die': 'Left to Die',
  'abandoned-new-repos': 'Weekend Projects',
  'rubber-stamp': 'Rubber Stamp Award',
  'lgtm-huge': 'LGTM, Allegedly',
  'approved-then-reverted': 'Approved, Then Reverted',
  'bot-babysitter': "Dependabot's Best Friend",
  'terminal-approvals': 'Approved Without Looking',
  'ignored-reviews': 'Left on Read',
  'ghosted-issues': 'Ghosted',
  'merged-red': 'Merged on Red',
  reverted: 'Ctrl+Z Energy',
  'red-pr-rate': 'CI Is a Suggestion',
  'fix-spiral': 'The Fix Spiral',
  'ci-babysitter': 'CI Babysitter',
  'self-revert': 'Undo, Undo, Undo',
  concessions: 'Humble Pie',
  'changes-requested': 'Back to the Drawing Board',
  'rejected-issues': 'Not Planned',
  'ai-coauthor': 'Co-Authored-By: Robots',
  'commit-crimes': 'Commit Message Crimes',
  typos: 'Speling Bee',
  temper: 'Keyboard Warrior',
  'late-night': 'Commit After Midnight',
};

export const NO_WITNESSES_TITLE = 'Self-Service';
