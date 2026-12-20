/**
 * The ONLY place stats become share content (roast-contract §7).
 *
 * Reads: period, totals.contributions, totals.prsMerged, day counts (sorted, so no date or gap
 * survives), shame.score, scoreLabel, persona, and per item title, stat, shareLine, basis, rank.
 * Never: summary, receipts, story, callbacks, footnote, login. `handle` and `quote` come only from opts.
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, GitHubStats, PersonaId } from '../api/types';
import type { ShareSelection } from './types';

export type ShareCardKind = ShareSelection['card'];

/** One offense as a card shows it. */
export interface ShareCharge {
  id: GitHubShameId;
  /** 1-based */
  rank: number;
  title: string;
  stat: string;
  shareLine: string;
  /** basis was 'sample': the stat is drawn with "*" and the card gets the sample footnote */
  sample: boolean;
}

export interface ShareData {
  /** "2026" */
  label: string;
  /** "Dec 21, 2025 – Dec 20, 2026": the exact dates always travel with the label */
  dates: string;
  /** "@login", only when the user opted in */
  handle?: string;
  /** one exact quote, only when the user opted in */
  quote?: string;
  contributions: number | null;
  prsMerged: number | null;
  /** up to 60 daily counts, tallest first */
  bars: number[];
  score: number;
  scoreLabel: string;
  /** `id` only picks the card colour; `sentence` is shown as "New Year's resolution: …" */
  persona: { id: PersonaId; name: string; line: string; sentence: string; sideOf?: string };
  /** sorted by rank */
  charges: ShareCharge[];
}

export interface ShareOptions {
  /** the login, without "@"; pass only when "Sign it (brave)" is checked */
  handle?: string;
  /** pass only when "Add one quote (braver)" is checked and a quote is chosen */
  quote?: string;
}

export const MAX_QUOTE_CHARS = 120;
export const BAR_COUNT = 60;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ymd(s: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

/** "2025-12-21", "2026-12-20" → "Dec 21, 2025 – Dec 20, 2026"; one day → "Mar 4, 2026" */
export function formatPeriodDates(from: string, to: string): string {
  const a = ymd(from);
  const b = ymd(to);
  if (!a || !b) return `${from} – ${to}`;
  const fa = `${MONTHS[a.m - 1]} ${a.d}, ${a.y}`;
  const fb = `${MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
  return fa === fb ? fa : `${fa} – ${fb}`;
}

/** Sorted tallest first, then sampled down to BAR_COUNT by rank, so the curve keeps its shape. */
export function sortedBars(counts: readonly number[], n = BAR_COUNT): number[] {
  const sorted = counts.filter((c) => Number.isFinite(c) && c > 0).sort((x, y) => y - x);
  if (sorted.length <= n) return sorted;
  return Array.from({ length: n }, (_, i) => sorted[Math.floor((i * sorted.length) / n)]);
}

/** One quote: single line, at most 120 characters, or nothing. */
export function cleanQuote(q: string | undefined): string | undefined {
  if (!q) return undefined;
  const s = q.replace(/\s+/g, ' ').trim();
  if (!s || Array.from(s).length > MAX_QUOTE_CHARS) return undefined;
  return s;
}

function cleanHandle(h: string | undefined): string | undefined {
  const s = h?.trim().replace(/^@+/, '');
  return s && /^[A-Za-z0-9-]{1,39}(\[bot\])?$/.test(s) ? `@${s}` : undefined;
}

export function toShareData(github: GitHubStats, opts: ShareOptions = {}): ShareData {
  const { period } = github.meta;
  const { shame } = github;
  const data: ShareData = {
    label: period.label,
    dates: formatPeriodDates(period.from, period.to),
    contributions: github.totals.contributions,
    prsMerged: github.totals.prsMerged,
    bars: sortedBars(github.calendar.map((d) => d.count)),
    score: shame.score,
    scoreLabel: shame.scoreLabel,
    persona: {
      id: shame.persona.id,
      name: shame.persona.name,
      line: shame.persona.line,
      sentence: shame.persona.sentence,
      ...(shame.persona.sideOf ? { sideOf: shame.persona.sideOf } : {}),
    },
    charges: [...shame.items]
      .sort((a, b) => a.rank - b.rank)
      .map((it) => ({
        id: it.id,
        rank: it.rank,
        title: it.title,
        stat: it.stat,
        shareLine: it.shareLine,
        sample: it.basis === 'sample',
      })),
  };
  const handle = cleanHandle(opts.handle);
  if (handle) data.handle = handle;
  const quote = cleanQuote(opts.quote);
  if (quote) data.quote = quote;
  return data;
}

// ------------------------------------------------------------ card content

export type ShareCardSpec = ShareSelection;

export const SUMMARY_OFFENSES = 3;
export const STORY_OFFENSES = 5;

/** The offenses a card shows, in order. */
export function chargesFor(spec: ShareCardSpec, data: ShareData): ShareCharge[] {
  if (spec.card === 'offense') {
    const c = data.charges.find((x) => x.id === spec.chargeId);
    return c ? [c] : [];
  }
  return data.charges.slice(0, spec.card === 'summary' ? SUMMARY_OFFENSES : STORY_OFFENSES);
}

/** An offense card whose offense is gone falls back to the summary. */
export function resolveCard(spec: ShareCardSpec, data: ShareData): ShareCardSpec {
  if (spec.card === 'offense' && !data.charges.some((c) => c.id === spec.chargeId)) return { card: 'summary' };
  if (spec.card !== 'offense' && spec.card !== 'story') return { card: 'summary' };
  return spec;
}

export function starred(c: ShareCharge): string {
  return c.sample ? `${c.stat}*` : c.stat;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** The year's totals that are known and non-zero: [["3,209", "contributions"], ["912", "PRs merged"]]. */
export function yearTotals(data: ShareData): [string, string][] {
  const out: [string, string][] = [];
  if (data.contributions) out.push([data.contributions.toLocaleString('en-US'), data.contributions === 1 ? 'contribution' : 'contributions']);
  if (data.prsMerged) out.push([data.prsMerged.toLocaleString('en-US'), data.prsMerged === 1 ? 'PR merged' : 'PRs merged']);
  return out;
}

/** "3,209 contributions · 912 PRs merged"; unknown or zero parts are omitted. No card draws this flat line any more. */
export function yearLine(data: ShareData): string {
  return yearTotals(data)
    .map(([n, what]) => `${n} ${what}`)
    .join(' · ');
}

export function personaPhrase(data: ShareData): string {
  return data.persona.sideOf ? `${data.persona.name}, with a side of ${data.persona.sideOf}` : data.persona.name;
}

export const RESOLUTION_LABEL = "New Year's resolution";

/** "New Year's resolution: Archive one repo a day." No year: only the period line carries dates. */
export function resolutionLine(data: ShareData): string {
  return `${RESOLUTION_LABEL}: ${data.persona.sentence}`;
}

/** What a card says when there is nothing to list. */
export const CLEAN_LINE = "Nothing to report. That's the suspicious part.";

/** The footnote on any card or copied text with a sampled stat. Stays clear that it is a sample. */
export const SAMPLE_NOTE = '* from a sample. Even we have limits.';

/** The sign-off on every copied humblebrag. */
export const SIGN_OFF = 'Agree? #grateful #shipping';

/** A sentence for the copied text: trimmed, ending in . ! or ? */
function sentenceOf(s: string): string {
  const t = s.trim();
  return /[.!?…]["”')]*$/.test(t) ? t : `${t}.`;
}

/**
 * The copied text, which is also the canvas's aria-label: a humblebrag post (sarcastic-deck §4).
 *
 * "Thrilled to share my GitHub Wrapped 2026 🚀 I'm The Undertaker, with a side of The Outlaw.
 * Shame score: 90 (Legendary Disaster). Key achievements: 83 ghost repos · 71% mention Claude ·
 * 12 rubber stamps*. New Year's resolution: Archive one repo a day until the grief passes.
 * Agree? #grateful #shipping"
 *
 * No year after "New Year's resolution": only the period label carries one.
 */
export function shareText(spec: ShareCardSpec, data: ShareData): string {
  const card = resolveCard(spec, data);
  const charges = chargesFor(card, data);
  const parts: string[] = [`Thrilled to share my GitHub Wrapped ${data.label}${data.handle ? ` (${data.handle})` : ''} 🚀`];
  if (card.card === 'offense') {
    const c = charges[0];
    parts.push(`Humbled to announce lowlight #${c.rank}: ${c.title} (${starred(c)}).`);
    parts.push(sentenceOf(c.shareLine));
    parts.push(`I'm ${data.persona.name}.`);
  } else {
    parts.push(`I'm ${personaPhrase(data)}.`);
    parts.push(`Shame score: ${data.score} (${data.scoreLabel}).`);
    parts.push(charges.length ? `Key achievements: ${charges.map(starred).join(' · ')}.` : "Key achievements: none, which is the suspicious part.");
    parts.push(sentenceOf(resolutionLine(data)));
  }
  if (data.quote) parts.push(`In my own words: “${data.quote}”`);
  parts.push(SIGN_OFF);
  const text = parts.join(' ');
  return charges.some((c) => c.sample) ? `${text}\n${SAMPLE_NOTE}` : text;
}

/** "2025–26" → "2025-26", "Mar–May 2026" → "mar-may-2026" */
export function labelSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'period';
}

/** github-wrapped-2026-summary.png, github-wrapped-2026-offense-ghost-towns.png */
export function shareFilename(spec: ShareCardSpec, data: ShareData): string {
  const card = resolveCard(spec, data);
  const name = card.card === 'offense' ? `offense-${card.chargeId}` : card.card;
  return `github-wrapped-${labelSlug(data.label)}-${name}.png`;
}
