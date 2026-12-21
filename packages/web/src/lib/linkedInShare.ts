/**
 * The two things the deck shares on LinkedIn: the Announcement's post and the misspellings
 * achievement. Their composer URLs are the page's only external links that don't come from
 * Receipt.url. Fixed copy and the merge count only: no repo names, no handle, nothing quoted.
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
