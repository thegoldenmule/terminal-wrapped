/** Shared date range helpers (shell, Claude, GitHub). */
export interface DateFilters { year?: number; since?: Date; until?: Date }
export interface DateRange { since?: Date; until?: Date }

/** year -> [Jan 1 00:00 local, Dec 31 23:59:59.999 local]; else since/until as given. `year` wins. */
export function resolveDateRange(f: DateFilters): DateRange {
  if (f.year !== undefined && Number.isFinite(f.year)) {
    return {
      since: new Date(f.year, 0, 1, 0, 0, 0, 0),
      until: new Date(f.year, 11, 31, 23, 59, 59, 999),
    };
  }
  const r: DateRange = {};
  if (f.since && !isNaN(f.since.getTime())) r.since = f.since;
  if (f.until && !isNaN(f.until.getTime())) r.until = f.until;
  return r;
}

/** Inclusive on both ends. A missing date is always in range (it can't be filtered). */
export function isInRange(d: Date | undefined, r: DateRange): boolean {
  if (!d || isNaN(d.getTime())) return true;
  if (r.since && d < r.since) return false;
  if (r.until && d > r.until) return false;
  return true;
}

/** True when the range has no bounds. */
export function isUnbounded(r: DateRange): boolean {
  return !r.since && !r.until;
}

/**
 * Parse a CLI date. A bare YYYY-MM-DD is interpreted in LOCAL time: start of day, or
 * end of day (23:59:59.999) when `endOfDay` is set, so `--until 2025-06-30` includes June 30.
 * Anything else goes through `new Date()`. Returns undefined if unparseable.
 */
export function parseDateInput(value: string | undefined, endOfDay = false): Date | undefined {
  if (!value) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
    const date = endOfDay ? new Date(y, mo, d, 23, 59, 59, 999) : new Date(y, mo, d, 0, 0, 0, 0);
    return isNaN(date.getTime()) ? undefined : date;
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? undefined : parsed;
}

/** Local-time YYYY-MM-DD. */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
