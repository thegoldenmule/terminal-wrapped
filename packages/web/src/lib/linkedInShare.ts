/**
 * What the deck shares on LinkedIn: the Announcement's post, the misspellings achievement, and the
 * post for the slideshow (share/data.ts, `slideshowText`). Their composer URLs are the page's only
 * external links that don't come from Receipt.url. The first two are fixed copy and the merge count
 * only; the slideshow's is a humblebrag like the copied ones, so it has the viewer's own handle. No
 * repo names and nothing quoted in any of them.
 * Pure (runs under node --test).
 */

import { plainText } from './announcement.ts';
import { COPY } from './copy.ts';

/** LinkedIn's post composer, prefilled with `text` as plain text. */
export function linkedInShareUrl(text: string): string {
  return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(plainText(text))}`;
}

/** The achievement as a post. Fixed: it never carries a word from the transcripts. */
export const ACHIEVEMENT_POST = `${COPY.achievementUnlocked} 🏆 ${COPY.achievementName}`;
