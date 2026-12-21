/**
 * The Announcement: a parody of a professional-network post. "N blindly merged pull requests taught
 * me 3 things about B2B sales:", then the feed cuts it off ("…see more"), and the only reactions are
 * from AIs. The cut-off and the reactions are fixed copy in the slide. No real site's name, logo or colours.
 * The one exception: "Share on LinkedIn →" opens LinkedIn's composer with the intro as plain text.
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubStats } from '../api/types';

export interface Announcement {
  /** the post's only line; **bold** allowed (RichText). Also the slide's heading. */
  intro: string;
}

const n = (x: number) => x.toLocaleString('en-US');

/** Needs prsMerged > 0; otherwise there is no post. */
export function announcement(github: GitHubStats): Announcement | null {
  const { prsMerged } = github.totals;
  if (prsMerged == null || prsMerged <= 0) return null;
  const prs = prsMerged === 1 ? 'pull request' : 'pull requests';
  return { intro: `**${n(prsMerged)}** blindly merged ${prs} taught me 3 things about B2B sales:` };
}

/**
 * LinkedIn's post composer, prefilled with the intro as plain text (only the merge count; no repo
 * names, no handle). The deck's one external link that doesn't come from Receipt.url.
 */
export function linkedInShareUrl(intro: string): string {
  return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(plainText(intro))}`;
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
