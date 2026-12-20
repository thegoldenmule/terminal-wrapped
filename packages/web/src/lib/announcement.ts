/**
 * The Announcement: a parody of a professional-network post, built from totals, with a "See
 * translation" that says what the post means. No real site's name, logo or colours.
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubStats } from '../api/types';

export interface Announcement {
  /** the post, one paragraph per line; **bold** allowed (RichText). The first line is the heading. */
  lines: string[];
  /** the translation, plain text */
  translation: string;
}

const n = (x: number) => x.toLocaleString('en-US');

/** The collaboration post needs at least this many merges… */
export const COLLAB_MIN_MERGES = 20;
/** …and at most one review given per this many merges. */
export const COLLAB_RATIO = 4;

/**
 * Needs prsMerged > 0. With at least 20 merges and reviews known and no more than a quarter of the
 * merges, the post brags about collaboration and the translation does the maths; otherwise it is
 * the short "humbled to share" post.
 */
export function announcement(github: GitHubStats): Announcement | null {
  const { prsMerged, reviewsGiven } = github.totals;
  if (prsMerged == null || prsMerged <= 0) return null;
  const custom = github.meta.period.kind === 'custom';
  if (prsMerged >= COLLAB_MIN_MERGES && reviewsGiven != null && reviewsGiven * COLLAB_RATIO <= prsMerged) {
    return {
      lines: [
        'Collaboration is my love language. 🤝',
        `${custom ? 'Lately' : 'This year'} I merged **${n(prsMerged)}** pull requests and reviewed **${n(reviewsGiven)}** of my teammates'.`,
        'Giving back matters. Agree?',
      ],
      translation: `I took ${n(prsMerged)}. I gave back ${n(reviewsGiven)}.`,
    };
  }
  const prs = prsMerged === 1 ? 'pull request' : 'pull requests';
  return {
    lines: [`Humbled to share I merged **${n(prsMerged)}** ${prs} ${custom ? 'lately' : 'this year'}. 🙏 No further questions. Agree?`],
    translation: `${n(prsMerged)}. That's the whole post.`,
  };
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
