/**
 * Calendar spine model: a Sunday-first week grid over the period, heat levels and beat marks.
 * Pure; type imports only (runs under node --test).
 */

import type { DayCount } from '../api/types';

export interface SpineMark {
  /** 1-based label shown on the calendar and on the beat card */
  n: number;
  from: string;
  to: string;
  /** beat headline, for the legend */
  label: string;
}

export interface SpineCell {
  date: string;
  count: number;
  /** 0 = none, 1..4 = quartiles of the non-zero days */
  level: 0 | 1 | 2 | 3 | 4;
  /** numbers of the marks covering this day */
  marks: number[];
}

export interface SpineBracket {
  n: number;
  label: string;
  startWeek: number;
  endWeek: number;
  lane: number;
  single: boolean;
}

export interface SpineModel {
  weeks: (SpineCell | null)[][];
  months: { label: string; week: number }[];
  brackets: SpineBracket[];
  lanes: number;
  total: number;
  activeDays: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parse(ymd: string): Date {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Thresholds at the 25th, 50th and 75th percentile of the non-zero counts. */
export function heatThresholds(counts: number[]): [number, number, number] {
  const nz = counts.filter((c) => c > 0).sort((a, b) => a - b);
  if (nz.length === 0) return [1, 1, 1];
  const q = (p: number) => nz[Math.min(nz.length - 1, Math.floor(p * (nz.length - 1)))];
  return [q(0.25), q(0.5), q(0.75)];
}

export function heatLevel(count: number, t: [number, number, number]): SpineCell['level'] {
  if (count <= 0) return 0;
  if (count <= t[0]) return 1;
  if (count <= t[1]) return 2;
  if (count <= t[2]) return 3;
  return 4;
}

export function buildSpine(days: DayCount[], marks: SpineMark[]): SpineModel {
  const empty: SpineModel = { weeks: [], months: [], brackets: [], lanes: 0, total: 0, activeDays: 0 };
  if (days.length === 0) return empty;

  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const counts = new Map<string, number>();
  for (const d of sorted) counts.set(d.date, (counts.get(d.date) ?? 0) + d.count);
  const first = sorted[0].date;
  const last = sorted[sorted.length - 1].date;
  const thresholds = heatThresholds([...counts.values()]);

  const start = parse(first);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const end = parse(last);

  const weeks: (SpineCell | null)[][] = [];
  const months: { label: string; week: number }[] = [];
  const weekOf = new Map<string, number>();
  let total = 0;
  let activeDays = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    const week: (SpineCell | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = ymd(cursor);
      if (date < first || date > last) {
        week.push(null);
      } else {
        const count = counts.get(date) ?? 0;
        total += count;
        if (count > 0) activeDays++;
        if (date === first || cursor.getUTCDate() === 1) {
          months.push({ label: MONTHS[cursor.getUTCMonth()], week: weeks.length });
        }
        weekOf.set(date, weeks.length);
        week.push({
          date,
          count,
          level: heatLevel(count, thresholds),
          marks: marks.filter((m) => date >= m.from && date <= m.to).map((m) => m.n),
        });
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }

  // Month labels need ~3 columns; drop one that would collide with the next.
  const spacedMonths = months.filter((m, i) => {
    const next = months[i + 1];
    return !next || next.week - m.week >= 3;
  });

  // Brackets: clamp each mark to the grid, then pack into lanes greedily by start.
  const placed = marks
    .map((m) => {
      const from = m.from < first ? first : m.from;
      const to = m.to > last ? last : m.to;
      if (from > to) return null;
      return {
        n: m.n,
        label: m.label,
        startWeek: weekOf.get(from) ?? 0,
        endWeek: weekOf.get(to) ?? weeks.length - 1,
        single: from === to,
      };
    })
    .filter((b): b is Omit<SpineBracket, 'lane'> => b !== null)
    .sort((a, b) => a.startWeek - b.startWeek || a.n - b.n);
  const laneEnds: number[] = [];
  const brackets: SpineBracket[] = placed.map((b) => {
    // Leave room for the number label (2 columns) after a bracket ends.
    let lane = laneEnds.findIndex((endWeek) => endWeek + 2 < b.startWeek);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.endWeek);
    } else {
      laneEnds[lane] = b.endWeek;
    }
    return { ...b, lane };
  });

  return { weeks, months: spacedMonths, brackets, lanes: laneEnds.length, total, activeDays };
}

/** The calendar cut into rows of whole weeks, as even as can be, none longer than `maxWeeks`. */
export function calendarRows(days: DayCount[], maxWeeks: number): DayCount[][] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return [];
  const start = parse(sorted[0].date);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const weekOf = (d: DayCount) => Math.floor((parse(d.date).getTime() - start.getTime()) / (7 * 86_400_000));
  const weeks = weekOf(sorted[sorted.length - 1]) + 1;
  const perRow = Math.ceil(weeks / Math.ceil(weeks / maxWeeks));
  const rows: DayCount[][] = [];
  for (const d of sorted) (rows[Math.floor(weekOf(d) / perRow)] ??= []).push(d);
  return rows.filter(Boolean);
}

/**
 * The busiest days that together hold at least half of all contributions, busiest first (ties go
 * to the earlier day). Empty when nothing was contributed. The Episodes slide lights these.
 */
export function busiestDays(days: DayCount[]): Set<string> {
  const total = days.reduce((a, d) => a + d.count, 0);
  const out = new Set<string>();
  if (total <= 0) return out;
  const sorted = days.filter((d) => d.count > 0).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  let sum = 0;
  for (const d of sorted) {
    if (sum * 2 >= total) break;
    out.add(d.date);
    sum += d.count;
  }
  return out;
}
