/**
 * GitHub date range: rolling last 365 days by default (a calendar-year default breaks in January).
 */
import { resolveDateRange, type DateFilters } from '../util/dateRange';

const DAY = 86_400_000;
const YEAR = 365 * DAY;

export interface GhRange {
  from: Date;
  to: Date;
  /** from used for contributionsCollection (spans over one year are rejected) */
  contribFrom: Date;
  clamped: boolean;
}

export function resolveGitHubRange(filters: DateFilters, now: Date = new Date()): GhRange {
  let from: Date | undefined;
  let to: Date | undefined;
  if (filters.year !== undefined) {
    from = new Date(filters.year, 0, 1, 0, 0, 0, 0);
    to = new Date(filters.year, 11, 31, 23, 59, 59, 999);
  } else if (filters.since || filters.until) {
    const r = resolveDateRange(filters);
    from = r.since ?? filters.since;
    to = r.until ?? filters.until;
  }
  if (!to || to.getTime() > now.getTime()) to = now;
  if (!from) from = new Date(to.getTime() - YEAR);
  if (from.getTime() > to.getTime()) from = new Date(to.getTime() - DAY);
  const clamped = to.getTime() - from.getTime() > YEAR + DAY;
  const contribFrom = clamped ? new Date(to.getTime() - YEAR) : from;
  return { from, to, contribFrom, clamped };
}

/** YYYY-MM-DD in local time (search qualifiers). */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Search qualifier range: "2025-12-20..2026-12-20" */
export function qRange(r: { from: Date; to: Date }): string {
  return `${ymd(r.from)}..${ymd(r.to)}`;
}

export function inRange(iso: string | undefined, r: { from: Date; to: Date }): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= r.from.getTime() && t <= r.to.getTime();
}

/** Split [from,to] into n contiguous windows (most recent first). */
export function splitWindows(r: { from: Date; to: Date }, n: number): { from: Date; to: Date }[] {
  const span = r.to.getTime() - r.from.getTime();
  const count = span < 28 * DAY ? 1 : n;
  const step = span / count;
  const out: { from: Date; to: Date }[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ from: new Date(r.from.getTime() + i * step), to: new Date(r.from.getTime() + (i + 1) * step) });
  }
  return out.reverse();
}
