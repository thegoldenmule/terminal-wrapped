/** Small helpers shared by the detectors and the story. */
import type { Coverage } from '../analytics/models';
import { isBotLogin } from './normalize';
import type { GhPullRequest, GhReview } from './types';

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;

export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${fmt(n)} ${n === 1 ? one : many}`;
}

export const ms = (iso: string | undefined): number => (iso ? Date.parse(iso) : NaN);

export function daysBetween(a: string | Date, b: string | Date): number {
  const ta = typeof a === 'string' ? Date.parse(a) : a.getTime();
  const tb = typeof b === 'string' ? Date.parse(b) : b.getTime();
  return (tb - ta) / DAY_MS;
}

export function isBotPr(pr: GhPullRequest): boolean {
  return pr.authorIsBot || isBotLogin(pr.author);
}

export function linesOf(pr: GhPullRequest): number | null {
  if (pr.additions === null && pr.deletions === null) return null;
  return (pr.additions ?? 0) + (pr.deletions ?? 0);
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** First line of a commit message. */
export function subjectOf(message: string): string {
  return (message.split(/\r?\n/)[0] ?? '').trim();
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/** "47s", "6 min", "3.2h", "41 days" */
export function fmtDuration(seconds: number): string {
  if (seconds < 120) return `${Math.max(0, Math.round(seconds))}s`;
  const mins = seconds / 60;
  if (mins < 90) return `${Math.round(mins)} min`;
  const hours = mins / 60;
  if (hours < 48) return `${round1(hours)}h`;
  return `${fmt(hours / 24)} days`;
}

/** "3:47 AM" */
export function fmtClock(hour: number, minute = 0): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Local YYYY-MM-DD for a timestamp in the machine timezone. */
export function localDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Date part of an ISO string in its own offset ("2026-10-21T23:10:00-05:00" -> "2026-10-21"). */
export function ownDate(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : localDate(iso);
}

/**
 * When could you have started reading? max(createdAt, readyForReviewAt,
 * your review request ≤ submittedAt, the reviewed commit's date ≤ submittedAt).
 */
export function reviewAnchor(pr: GhPullRequest, review: GhReview, login: string): number {
  const sub = ms(review.submittedAt);
  let anchor = ms(pr.createdAt);
  const consider = (iso: string | undefined) => {
    const t = ms(iso);
    if (Number.isFinite(t) && t <= sub && (!Number.isFinite(anchor) || t > anchor)) anchor = t;
  };
  consider(pr.readyForReviewAt);
  consider(pr.reviewRequestedAt?.[login]);
  consider(review.commitDate);
  return anchor;
}

/** My reviews on a PR, oldest first. */
export function myReviews(pr: GhPullRequest, login: string): GhReview[] {
  const l = login.toLowerCase();
  return pr.reviews.filter((r) => r.author.toLowerCase() === l).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

export function topN<K>(counts: Map<K, number>, n: number): [K, number][] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
}

export function bump<K>(m: Map<K, number>, k: K, by = 1): void {
  m.set(k, (m.get(k) ?? 0) + by);
}

export function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** "commits" -> "commit", "pull requests" -> "pull request" (plural nouns only). */
function singular(noun: string): string {
  return noun.endsWith('s') ? noun.slice(0, -1) : noun;
}

const nounFor = (n: number, noun: string) => (n === 1 ? singular(noun) : noun);

/**
 * The only source of basis wording: says what was read when a list is incomplete,
 * undefined when it is complete. `noun` is plural ("commits", "pull requests").
 *   total known:   "From 800 of 12,471 commits, read in batches from 12 of 12 months."
 *   total unknown: "From the 800 commits GitHub returned."
 */
export function coverageNote(cov: Coverage, noun: string): string | undefined {
  if (cov.complete) return undefined;
  if (cov.total === null) return `From the ${fmt(cov.read)} ${nounFor(cov.read, noun)} GitHub returned.`;
  const months = cov.monthsTotal > 0 ? `, read in batches from ${fmt(cov.monthsRead)} of ${plural(cov.monthsTotal, 'month')}` : '';
  return `From ${fmt(cov.read)} of ${fmt(cov.total)} ${nounFor(cov.total, noun)}${months}.`;
}
