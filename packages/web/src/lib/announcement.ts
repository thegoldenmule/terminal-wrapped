/**
 * The Announcement: a parody of a professional-network post. "N merged pull requests taught me 3
 * things about B2B sales:", then the feed cuts it off ("…see more"), and the only reactions are from
 * AIs. The cut-off and the reactions are fixed copy in the slide. No real site's name, logo or colours.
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
  return { intro: `**${n(prsMerged)}** merged ${prs} taught me 3 things about B2B sales:` };
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
