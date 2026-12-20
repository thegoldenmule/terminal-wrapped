/**
 * Date wording for the page. Pure, no imports beyond types (runs under node --test).
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

function toLocalDate(isoOrYmd: string): Date {
  const m = YMD.exec(isoOrYmd);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(isoOrYmd);
}

/** "2025-12-21" or an ISO time → "Dec 21, 2025" */
export function formatLongDate(isoOrYmd: string): string {
  const d = toLocalDate(isoOrYmd);
  if (Number.isNaN(d.getTime())) return isoOrYmd;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "Dec 21, 2025 – Dec 20, 2026"; one day → "Dec 20, 2026" */
export function formatDateSpan(from: string, to: string): string {
  const a = formatLongDate(from);
  const b = formatLongDate(to);
  return a === b ? a : `${a} – ${b}`;
}

/** ISO → "Oct 14, 2026 · 11:12 PM" in the viewer's local time */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const h = d.getHours();
  const hour = h % 12 === 0 ? 12 : h % 12;
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${formatLongDate(iso)} · ${hour}:${min} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "2026-02-04" → "Feb 4" */
export function formatMonthDay(ymd: string): string {
  const d = toLocalDate(ymd);
  if (Number.isNaN(d.getTime())) return ymd;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "2026-02-04", "2026-02-19" → "Feb 4 – Feb 19"; same day → "Feb 4" */
export function formatShortSpan(from: string, to: string): string {
  return from === to ? formatMonthDay(from) : `${formatMonthDay(from)} – ${formatMonthDay(to)}`;
}
