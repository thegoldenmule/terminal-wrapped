/**
 * Pure formatting helpers. No React, no imports (runs under node --test).
 * All relative dates are computed against an explicit reference date, never Date.now().
 */

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** en-US grouping: 12847 → "12,847" */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** < 10k → formatNumber; otherwise 3 significant digits with K/M/B/T: "12.8K", "2.4M", "1.47B". */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  let abs = Math.abs(n);
  if (abs < 10_000) return formatNumber(n);
  const units = ['', 'K', 'M', 'B', 'T'];
  let u = 0;
  while (abs >= 1000 && u < units.length - 1) {
    abs /= 1000;
    u++;
  }
  let rounded = Number(abs.toPrecision(3));
  if (rounded >= 1000 && u < units.length - 1) {
    rounded = Number((rounded / 1000).toPrecision(3));
    u++;
  }
  return `${sign}${String(rounded)}${units[u]}`;
}

/** share is 0..1 → "42%" (digits=0) or "42.5%" */
export function formatPercent(share: number, digits = 0): string {
  if (!Number.isFinite(share)) return '—';
  return `${(share * 100).toFixed(digits)}%`;
}

/** 0 → "12 AM", 15 → "3 PM" */
export function formatHour(h: number): string {
  const hour = ((Math.round(h) % 24) + 24) % 24;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

/** minutes → "5h 12m" | "45m" | "3h" */
export function formatDuration(min: number): string {
  if (!Number.isFinite(min) || min <= 0) return '0m';
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** "YYYY-MM-DD" → local Date (never `new Date('YYYY-MM-DD')`, which is UTC). */
export function parseYmd(s: string): Date {
  const m = YMD_RE.exec(s);
  if (!m) return new Date(s);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Accepts either a YYYY-MM-DD (local) or a full ISO timestamp. */
export function toDate(isoOrYmd: string): Date {
  return YMD_RE.test(isoOrYmd) ? parseYmd(isoOrYmd) : new Date(isoOrYmd);
}

/** "Sep 17", or "Sep 17, 2025" when the year differs from refIso's year. Omit refIso → never show the year. */
export function formatDateShort(isoOrYmd: string, refIso?: string): string {
  const d = toDate(isoOrYmd);
  if (Number.isNaN(d.getTime())) return isoOrYmd;
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (refIso) {
    const ref = toDate(refIso);
    if (!Number.isNaN(ref.getTime()) && ref.getFullYear() !== d.getFullYear()) {
      return `${base}, ${d.getFullYear()}`;
    }
  }
  return base;
}

/** Relative date against refIso: "today", "yesterday", "5 days ago", "3 weeks ago", "4 months ago", "2 years ago". */
export function formatRelative(atIso: string, refIso: string): string {
  const at = toDate(atIso).getTime();
  const ref = toDate(refIso).getTime();
  if (Number.isNaN(at) || Number.isNaN(ref)) return '';
  const days = (ref - at) / DAY_MS;
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 14) return `${Math.floor(days)} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) {
    const months = Math.max(2, Math.round(days / 30));
    return `${months} months ago`;
  }
  const years = Math.floor(days / 365);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

function formatMonthYear(isoOrYmd: string): string {
  const d = toDate(isoOrYmd);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Same year → "2026"; else "Jan 2025 - Dec 2026"; one-sided → "Since …"/"Until …"; none → "". */
export function formatDateRange(start?: string, end?: string): string {
  if (start && end) {
    const s = toDate(start);
    const e = toDate(end);
    if (s.getFullYear() === e.getFullYear()) return String(s.getFullYear());
    return `${formatMonthYear(start)} - ${formatMonthYear(end)}`;
  }
  if (start) return `Since ${formatMonthYear(start)}`;
  if (end) return `Until ${formatMonthYear(end)}`;
  return '';
}

/** Number of heatmap weeks to cover start..end: clamp(weeks + 1, 12, 53). Missing bounds → 53. */
export function weeksSpan(start?: string, end?: string): number {
  if (!start || !end) return 53;
  const s = toDate(start).getTime();
  const e = toDate(end).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 53;
  const weeks = Math.floor(Math.max(0, e - s) / (7 * DAY_MS));
  return Math.min(53, Math.max(12, weeks + 1));
}

/** 'rubber-stamp' → "Rubber stamp"; 'abandonedProjects' → "Abandoned projects" */
export function humanizeId(id: string): string {
  const words = id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Returns the word only (no number): pluralize(1,'session') → "session"; pluralize(3,'session') → "sessions". */
export function pluralize(n: number, one: string, many: string = one + 's'): string {
  return n === 1 ? one : many;
}
