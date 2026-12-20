/**
 * The Announcement: a parody of a professional-network post, built from totals. No real company's
 * name, logo or colours. Pure; type imports only (runs under node --test).
 */

import type { GitHubStats } from '../api/types';

export interface Announcement {
  /** **bold** allowed (RichText) */
  text: string;
  /** "👏 640", or null in the fallback */
  applause: string | null;
  caption: string | null;
}

const n = (x: number) => x.toLocaleString('en-US');

/**
 * Needs prsMerged > 0. With reviews known and fewer than merges, the post brags about both and the
 * applause count is the review count; otherwise it is the short "quality over quantity" post.
 */
export function announcement(github: GitHubStats): Announcement | null {
  const { prsMerged, reviewsGiven } = github.totals;
  if (prsMerged == null || prsMerged <= 0) return null;
  const when = github.meta.period.kind === 'custom' ? 'lately' : 'this year';
  if (reviewsGiven == null || reviewsGiven >= prsMerged) {
    return {
      text: `Excited to share I merged **${n(prsMerged)}** ${prsMerged === 1 ? 'PR' : 'PRs'}. Quality over quantity. Agree?`,
      applause: null,
      caption: null,
    };
  }
  return {
    text:
      `Thrilled to announce I merged **${n(prsMerged)} ${prsMerged === 1 ? 'pull request' : 'pull requests'}** ${when} 🚀 ` +
      `Reviewed **${n(reviewsGiven)}** of other people's. Grateful for every one of them. Agree?`,
    applause: `👏 ${n(reviewsGiven)}`,
    caption: 'Same as your review count. Funny how that works.',
  };
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
