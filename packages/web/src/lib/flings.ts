/**
 * FlingStrip model: consecutive months with the same top repo merged into one segment.
 * Pure; type imports only (runs under node --test).
 */

import type { StoryMonth } from '../api/types';

export interface FlingSegment {
  /** "Aug" or "Aug–Nov 2026" style label built from month labels */
  span: string;
  repo?: string;
  months: number;
  /** this repo led the most months overall */
  favourite: boolean;
}

/** "owner/name" → "name": the owner is usually the same everywhere and eats the narrow cells. */
export function repoShortName(repo: string): string {
  const name = repo.slice(repo.lastIndexOf('/') + 1);
  return name || repo;
}

function shortMonth(label: string): string {
  return label.split(' ')[0] ?? label;
}

export function flingSegments(months: StoryMonth[]): FlingSegment[] {
  const runs: { first: string; last: string; repo?: string; months: number }[] = [];
  for (const m of months) {
    const prev = runs[runs.length - 1];
    if (prev && prev.repo === m.topRepo) {
      prev.last = m.label;
      prev.months++;
    } else {
      runs.push({ first: m.label, last: m.label, repo: m.topRepo, months: 1 });
    }
  }
  const led = new Map<string, number>();
  for (const m of months) if (m.topRepo) led.set(m.topRepo, (led.get(m.topRepo) ?? 0) + 1);
  let best: string | undefined;
  let bestCount = 1;
  for (const [repo, n] of led) {
    if (n > bestCount) {
      best = repo;
      bestCount = n;
    }
  }
  return runs.map((r) => ({
    span: r.first === r.last ? shortMonth(r.first) : `${shortMonth(r.first)}–${shortMonth(r.last)}`,
    repo: r.repo,
    months: r.months,
    favourite: best !== undefined && r.repo === best,
  }));
}
