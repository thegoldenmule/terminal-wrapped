/**
 * The stats a slide's image may be drawn from: everything the slide shows, minus whatever comes from
 * a private repo. The image renderer is only ever given this copy, so what is not in here can't end
 * up in a picture. Pure; type imports only (runs under node --test).
 *
 * The user sees the picture before sharing it, so public repo names, titles, commit subjects, their
 * prompts and their misspellings stay. A private pull request leaves with its card, a private fix loop
 * with its log; both slides already have a layout without them.
 */

import type { GitHubStats, Receipt, ShameItem, StoryBeat } from '../api/types';

const isPublic = (r: Receipt) => !r.private;

/** A beat is about its first receipt: when that one is private the others would tell another story. */
function publicBeat(beat: StoryBeat): StoryBeat {
  return { ...beat, receipts: beat.receipts[0]?.private ? [] : beat.receipts.filter(isPublic) };
}

/** The loop's own steps carry no repo; its receipts are commits of the same repo, and they do. */
function publicItem({ loop, ...item }: ShameItem): ShameItem {
  const known = item.receipts.length > 0 && item.receipts.every(isPublic);
  return { ...item, summary: '', receipts: item.receipts.filter(isPublic), ...(loop && known ? { loop } : {}) };
}

/** Summaries, months and callbacks can name any repo without saying whether it is private, and no slide shows them. */
export function publicOnly(github: GitHubStats): GitHubStats {
  const { story, shame } = github;
  return {
    ...github,
    story: { ...story, months: [], acts: story.acts.map((act) => ({ ...act, beats: act.beats.map(publicBeat) })) },
    shame: { ...shame, callbacks: [], items: shame.items.map(publicItem) },
  };
}
