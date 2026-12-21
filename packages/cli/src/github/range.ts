/**
 * The wrapped period: rolling last 365 days by default (a calendar-year default breaks in January),
 * plus its label. Every fetch uses this one range, so every number covers the same days.
 */
import type { Period } from '../analytics/models';
import { formatLocalDate, resolveDateRange, type DateFilters } from '../util/dateRange';

const DAY = 86_400_000;
const PERIOD_DAYS = 365;

export interface GhRange {
  from: Date;
  /** never later than now */
  to: Date;
  period: Period;
}

export function resolveGitHubRange(filters: DateFilters, now: Date = new Date()): GhRange {
  const requested = resolveDateRange(filters);
  let to = requested.until ?? now;
  if (to > now) to = now;
  let from = requested.since ?? startOfDay(to, PERIOD_DAYS - 1);

  // The whole request lies in the future: fall back to today.
  const inFuture = from > to;
  if (inFuture) from = startOfDay(to);

  // contributionsCollection rejects spans over one year.
  const clamped = from <= oneYearBefore(to);
  if (clamped) from = startOfDay(to, PERIOD_DAYS - 1);

  const days = calendarDays(from, to);
  const byYear = filters.year !== undefined && !inFuture;
  const hasFlags = filters.year !== undefined || !!requested.since || !!requested.until;
  return {
    from,
    to,
    period: {
      label: byYear ? String(filters.year) : periodLabel(from, to, days),
      kind: byYear ? 'year' : hasFlags ? 'custom' : 'rolling',
      from: formatLocalDate(from),
      to: formatLocalDate(to),
      days,
      clamped,
    },
  };
}

/** "in 2026" | "in the last 365 days" | "in this period" */
export function periodPhrase(period: Period): string {
  if (period.kind === 'year') return `in ${period.label}`;
  if (period.kind === 'rolling') return 'in the last 365 days';
  return 'in this period';
}

/** Local midnight, `daysBack` calendar days before `d`. */
function startOfDay(d: Date, daysBack = 0): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysBack);
}

function oneYearBefore(d: Date): Date {
  const out = new Date(d);
  out.setFullYear(d.getFullYear() - 1);
  return out;
}

/** Local calendar days, inclusive of both ends (DST-safe). */
function calendarDays(from: Date, to: Date): number {
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((utc(to) - utc(from)) / DAY) + 1;
}

function periodLabel(from: Date, to: Date, days: number): string {
  const fromYear = from.getFullYear();
  const toYear = to.getFullYear();
  if (days >= 330) {
    for (let y = fromYear; y <= toYear; y++) {
      const first = y === fromYear ? from : new Date(y, 0, 1);
      const last = y === toYear ? to : new Date(y, 11, 31);
      if (calendarDays(first, last) >= days * 0.9) return String(y);
    }
    return `${fromYear}–${String(toYear % 100).padStart(2, '0')}`;
  }
  const month = (d: Date) => d.toLocaleString('en-US', { month: 'short' });
  if (fromYear !== toYear) return `${month(from)} ${fromYear} – ${month(to)} ${toYear}`;
  if (from.getMonth() !== to.getMonth()) return `${month(from)}–${month(to)} ${toYear}`;
  return `${month(to)} ${toYear}`;
}

/** YYYY-MM-DD in local time (search qualifiers). */
export const ymd = formatLocalDate;

const isoSeconds = (d: Date) => `${d.toISOString().slice(0, 19)}Z`;

/**
 * Search qualifier range: whole local days, as instants ("2025-12-20T06:00:00Z..2026-12-21T05:59:59Z").
 * GitHub reads a bare date as a UTC day, which would move every evening west of Greenwich to the
 * next day. Day-granular, so same-day reruns share cache keys.
 */
export function qRange(r: { from: Date; to: Date }): string {
  return `${isoSeconds(startOfDay(r.from))}..${isoSeconds(endOfDay(r.to))}`;
}

/** Search qualifier value for the start of the period: "2025-12-20T06:00:00Z" */
export function qFrom(r: { from: Date }): string {
  return isoSeconds(startOfDay(r.from));
}

/**
 * contributionsCollection from/to. GitHub keeps only the UTC date of each and counts both days
 * whole, so these are the period's dates in UTC; local midnights would add a day at one end.
 */
export function contributionWindow(r: { from: Date; to: Date }): { from: string; to: string } {
  return { from: `${ymd(r.from)}T00:00:00Z`, to: `${ymd(r.to)}T23:59:59Z` };
}

export function inRange(iso: string | undefined, r: { from: Date; to: Date }): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= r.from.getTime() && t <= r.to.getTime();
}

/** 23:59:59 local on the same calendar day. Day-granular, so same-day reruns share cache keys. */
export function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 0);
}

/** Local midnight of the same calendar day. */
export function startOfLocalDay(d: Date): Date {
  return startOfDay(d);
}

/** A calendar month cut to the period. `from` is local midnight, `to` is end of its last local day. */
export interface PeriodMonth {
  from: Date;
  to: Date;
  /** local YYYY-MM-DD, inclusive */
  fromYmd: string;
  toYmd: string;
  /** false when the period covers only part of this calendar month */
  full: boolean;
}

/** Story months: calendar months cut to the period, oldest first (up to 13). */
export function periodMonths(r: { from: Date; to: Date }): PeriodMonth[] {
  const out: PeriodMonth[] = [];
  const first = startOfDay(r.from);
  const last = startOfDay(r.to);
  let cur = new Date(first.getFullYear(), first.getMonth(), 1);
  while (cur <= last) {
    const monthEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    const from = cur < first ? first : cur;
    const lastDay = monthEnd > last ? last : monthEnd;
    out.push({
      from,
      to: endOfDay(lastDay),
      fromYmd: ymd(from),
      toYmd: ymd(lastDay),
      full: from.getDate() === 1 && lastDay.getTime() === monthEnd.getTime(),
    });
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  return out;
}

/** A sampling window (PRs, commits): one or more consecutive story months. */
export interface SampleWindow {
  from: Date;
  to: Date;
  /** indices into periodMonths(), ascending */
  months: number[];
}

/**
 * Sampling windows: the story months, with any piece under 15 days merged into its neighbour.
 * A period under 45 days is one window. Oldest first.
 */
export function sampleWindows(r: { from: Date; to: Date }): SampleWindow[] {
  const months = periodMonths(r);
  if (!months.length) return [];
  const dayCount = (m: PeriodMonth) => calendarDays(m.from, m.to);
  const total = calendarDays(months[0].from, months[months.length - 1].to);
  const one = (from: number, to: number): SampleWindow => ({
    from: months[from].from,
    to: months[to].to,
    months: Array.from({ length: to - from + 1 }, (_, k) => from + k),
  });
  if (total < 45 || months.length === 1) return [one(0, months.length - 1)];
  const groups: number[][] = months.map((_, i) => [i]);
  if (dayCount(months[0]) < 15) {
    groups[1] = [0, ...groups[1]];
    groups[0] = [];
  }
  const lastI = months.length - 1;
  if (dayCount(months[lastI]) < 15 && groups[lastI - 1].length) {
    groups[lastI - 1] = [...groups[lastI - 1], lastI];
    groups[lastI] = [];
  }
  return groups.filter((g) => g.length).map((g) => one(g[0], g[g.length - 1]));
}

/** Merge consecutive windows into at most `k` groups of near-equal size (REST fallback). Oldest first. */
export function groupWindows(windows: SampleWindow[], k: number): SampleWindow[] {
  if (windows.length <= k) return windows;
  const out: SampleWindow[] = [];
  for (let g = 0; g < k; g++) {
    const a = Math.floor((g * windows.length) / k);
    const b = Math.floor(((g + 1) * windows.length) / k) - 1;
    out.push({ from: windows[a].from, to: windows[b].to, months: windows.slice(a, b + 1).flatMap((w) => w.months) });
  }
  return out;
}

/**
 * Visit order for n windows: indices sorted by their bit-reversed value, so any prefix is
 * spread across the whole period.
 */
export function spreadOrder(n: number): number[] {
  if (n <= 0) return [];
  let bits = 0;
  while (1 << bits < n) bits++;
  const rev = (i: number) => {
    let out = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) out |= 1 << (bits - 1 - b);
    return out;
  };
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => rev(a) - rev(b));
}
