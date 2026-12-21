/**
 * The Announcement: a parody of a professional-network post. "N blindly merged pull requests taught
 * me 3 things about B2B sales:" (just "merged" unless N is known to be unreviewed), then the feed cuts it off ("…see more"), and the only reactions are
 * from AIs. The cut-off and the reactions are fixed copy in the slide. No real site's name, logo or colours.
 * The one exception: "Share on LinkedIn →" opens LinkedIn's composer with the intro as plain text (`linkedInShare.ts`).
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubStats } from '../api/types';

export interface Announcement {
  /** the post's only line; **bold** allowed (RichText). Also the slide's heading. */
  intro: string;
}

const n = (x: number) => x.toLocaleString('en-US');

/**
 * This gets posted in public, so it has to be true: "blindly" only with an exact count of unreviewed
 * self-merges, otherwise every merge, without the word. Neither above 0: no post.
 */
export function announcement(github: GitHubStats): Announcement | null {
  const unreviewed = github.shame.items.find((i) => i.id === 'cowboy-merge' && i.basis === 'exact')?.count ?? 0;
  const blindly = unreviewed > 0;
  const count = blindly ? unreviewed : (github.totals.prsMerged ?? 0);
  if (count <= 0) return null;
  const prs = count === 1 ? 'pull request' : 'pull requests';
  return { intro: `**${n(count)}** ${blindly ? 'blindly merged' : 'merged'} ${prs} taught me 3 things about B2B sales:` };
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
