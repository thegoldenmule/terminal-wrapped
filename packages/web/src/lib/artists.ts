/**
 * Top Artists: the monthly favourite repos (story.months[].topRepo) as a music chart, ranked by
 * months at No. 1, each with a caption from its months count and run. Page only, never on cards.
 * Pure; type imports only (runs under node --test).
 */

import type { StoryMonth } from '../api/types';

export interface ArtistRow {
  rank: number;
  repo: string;
  /** months at No. 1 */
  months: number;
  caption: string;
}

export const ARTISTS_MAX = 5;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function monthName(ymd: string): string {
  const m = Number(ymd.slice(5, 7));
  return MONTHS[m - 1] ?? ymd;
}

/** "5 favourites. Commitment issues." */
export function artistsHeading(k: number): string {
  return `${k} favourites. Commitment issues.`;
}

/**
 * Rows for the chart, best first (months at No. 1, then the more recent lead), at most ARTISTS_MAX.
 * Null when fewer than two distinct repos ever led a month.
 */
export function topArtists(months: StoryMonth[]): { rows: ArtistRow[]; distinct: number } | null {
  const stats = new Map<string, { count: number; run: number; best: number; last: number }>();
  months.forEach((m, i) => {
    if (!m.topRepo) return;
    const s = stats.get(m.topRepo) ?? { count: 0, run: 0, best: 0, last: -2 };
    s.run = s.last === i - 1 ? s.run + 1 : 1;
    s.best = Math.max(s.best, s.run);
    s.count++;
    s.last = i;
    stats.set(m.topRepo, s);
  });
  if (stats.size < 2) return null;
  const final = months.length - 1;
  const ranked = [...stats.entries()].sort((a, b) => b[1].count - a[1].count || b[1].last - a[1].last);
  // each case has a second line, so two rows in the same case don't repeat each other
  const used = new Set<string>();
  const pick = (...lines: string[]) => {
    const line = lines.find((l) => !used.has(l)) ?? lines[0];
    used.add(line);
    return line;
  };
  const rows = ranked.slice(0, ARTISTS_MAX).map(([repo, s], i): ArtistRow => {
    let caption: string;
    if (s.count >= 3 && s.best >= 3) caption = pick('At this point you should be splitting rent.', 'Practically cohabiting.');
    else if (s.count >= 3) caption = pick('On again, off again. Mostly on.', 'Keeps coming back. So do you.');
    else if (s.last === final) caption = s.count === 1 ? pick('The rebound.', 'The new one. Give it a month.') : pick('Still going. For now.', 'Current situation. Unlabelled.');
    else if (s.count === 1) caption = pick('We all have that one.', 'One month. No regrets. Some regrets.');
    else caption = pick(`Ghosted in ${monthName(months[s.last + 1].from)}.`, `Left on read in ${monthName(months[s.last + 1].from)}.`);
    return { rank: i + 1, repo, months: s.count, caption };
  });
  return { rows, distinct: stats.size };
}
