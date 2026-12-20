/**
 * The single source of truth for which sources / chapters / finale render.
 * Presence of the block (stats.claude / stats.github) is the truth; meta.sources is only a hint.
 */

import type { CombinedShame, Stats } from '../api/types';
import { getCombinedShame } from './shame';
import { toDate } from './format';

export type ChapterId = 'shell' | 'claude' | 'github';

export interface Availability {
  shell: boolean;
  claude: boolean;
  github: boolean;
  /** present, in order shell, claude, github */
  chapters: ChapterId[];
  /** chapters.length >= 2 */
  multi: boolean;
  combined: CombinedShame | null;
  quotesWithheld: boolean;
  /** meta.generatedAt; used for every relative date (never Date.now()) */
  referenceDate: string;
  year: number;
  /** YYYY-MM-DD bounds over all present sources */
  unionRange: { start?: string; end?: string };
}

function ymd(s: string | undefined): string | undefined {
  if (!s) return undefined;
  return s.slice(0, 10);
}

export function getAvailability(stats: Stats): Availability {
  const meta = stats.meta;
  const shell =
    meta.sources?.shell !== false && meta.totalCommands > 0 && (stats.topCommands?.length ?? 0) > 0;
  const claude = stats.claude != null;
  const github = stats.github != null;

  const chapters: ChapterId[] = [];
  if (shell) chapters.push('shell');
  if (claude) chapters.push('claude');
  if (github) chapters.push('github');

  const starts: string[] = [];
  const ends: string[] = [];
  const add = (start?: string, end?: string) => {
    const s = ymd(start);
    const e = ymd(end);
    if (s) starts.push(s);
    if (e) ends.push(e);
  };
  if (shell) add(meta.dateRange?.start, meta.dateRange?.end);
  if (claude) add(stats.claude!.meta.dateRange?.start, stats.claude!.meta.dateRange?.end);
  if (github) add(stats.github!.meta.range?.from, stats.github!.meta.range?.to);
  starts.sort();
  ends.sort();
  const unionRange = { start: starts[0], end: ends[ends.length - 1] };

  const referenceDate = meta.generatedAt;
  const refYear = toDate(referenceDate).getFullYear();
  const year =
    meta.filters?.year ?? (unionRange.end ? toDate(unionRange.end).getFullYear() : Number.isNaN(refYear) ? new Date().getFullYear() : refYear);

  const quotesWithheld = meta.quotesIncluded === false || stats.claude?.meta.quotesIncluded === false;

  return {
    shell,
    claude,
    github,
    chapters,
    multi: chapters.length >= 2,
    combined: chapters.length > 0 ? getCombinedShame(stats) : null,
    quotesWithheld,
    referenceDate,
    year,
    unionRange,
  };
}
