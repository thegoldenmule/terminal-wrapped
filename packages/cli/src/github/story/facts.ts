/** Calendar facts and date wording shared by the story and the callbacks. Pure. */
import type { DayCount } from '../../analytics/models';
import type { DetectorContext, GitHubDataset } from '../types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const parts = (date: string) => ({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) - 1, d: Number(date.slice(8, 10)) });

/** "2026-11-03" -> "Nov 3" */
export const fmtDay = (date: string): string => `${MONTHS[parts(date).m].slice(0, 3)} ${parts(date).d}`;
/** "2026-07-01" -> "July" */
export const monthName = (date: string): string => MONTHS[parts(date).m];
/** "2026-03-01" -> "Mar 2026" */
export const monthLabel = (date: string): string => `${MONTHS[parts(date).m].slice(0, 3)} ${parts(date).y}`;
/** "2023-03-14" -> "March 2023" */
export const monthYear = (date: string): string => `${MONTHS[parts(date).m]} ${parts(date).y}`;
/** 0 = Sunday */
export const weekdayOf = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay();

export const sum = (ns: number[]): number => ns.reduce((a, b) => a + b, 0);

export interface CalendarFacts {
  /** every calendar day of the period that GitHub reported, oldest first */
  days: DayCount[];
  /** N: contributions */
  total: number;
  /** D: calendar days in the period */
  periodDays: number;
  /** A: days with at least one contribution */
  activeDays: number;
  /** H: fewest days holding at least half of N (0 when N = 0) */
  halfDays: number;
}

/** null when GitHub gave no calendar (REST mode, or contributions unavailable). */
export function calendarFacts(ds: GitHubDataset, ctx: DetectorContext): CalendarFacts | null {
  const { from, to, days: periodDays } = ctx.period;
  const days = (ds.contributions?.calendar ?? [])
    .filter((d) => d.date >= from && d.date <= to)
    .map(({ date, count }) => ({ date, count: Math.max(0, count) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) return null;
  const total = sum(days.map((d) => d.count));
  const activeDays = days.filter((d) => d.count > 0).length;
  let halfDays = 0;
  if (total > 0) {
    let acc = 0;
    for (const c of days.map((d) => d.count).sort((a, b) => b - a)) {
      acc += c;
      halfDays++;
      if (acc * 2 >= total) break;
    }
  }
  return { days, total, periodDays, activeDays, halfDays };
}

/** The opening's "half of them" variant applies. */
export function usesHalfOpening(f: CalendarFacts | null): CalendarFacts | null {
  return f && f.total >= 100 && f.periodDays > 0 && f.halfDays / f.periodDays <= 0.25 ? f : null;
}
