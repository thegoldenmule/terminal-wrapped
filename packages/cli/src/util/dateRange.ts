/** Shared date range helpers. STUB. */
export interface DateFilters { year?: number; since?: Date; until?: Date }
export interface DateRange { since?: Date; until?: Date }
/** year -> [Jan 1 00:00 local, Dec 31 23:59:59.999 local]; else since/until as given. */
export function resolveDateRange(f: DateFilters): DateRange { return { since: f.since, until: f.until }; }
export function isInRange(d: Date | undefined, r: DateRange): boolean { void d; void r; return true; }
