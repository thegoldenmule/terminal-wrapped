/**
 * The ONLY place stats become share content (roast-contract §7).
 *
 * Reads: period, day counts (sorted, so no date or gap survives), shame.score, scoreLabel, persona,
 * the login when it is the viewer's own, and per item title, stat, shareLine, basis, rank.
 * Never: summary, receipts, story, callbacks, footnote, any quote, anyone else's login.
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
  /** "@login"; absent when the year is someone else's */
  handle?: string;
  /** up to 60 daily counts, tallest first */
  bars: number[];
  score: number;
  scoreLabel: string;
  /** `id` only picks the card colour; `sentence` is shown as "New Year's resolution: …" */
  persona: { id: PersonaId; name: string; line: string; sentence: string; sideOf?: string };
  /** sorted by rank */
  charges: ShareCharge[];
}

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

function cleanHandle(h: string): string | undefined {
  const s = h.trim().replace(/^@+/, '');
  return s && /^[A-Za-z0-9-]{1,39}(\[bot\])?$/.test(s) ? `@${s}` : undefined;
}

export function toShareData(github: GitHubStats): ShareData {
  const { period, login, isViewer } = github.meta;
  const { shame } = github;
  const data: ShareData = {
    label: period.label,
    dates: formatPeriodDates(period.from, period.to),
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
  const handle = isViewer ? cleanHandle(login) : undefined;
  if (handle) data.handle = handle;
  return data;
}

// ------------------------------------------------------------ card content

export type ShareCardSpec = ShareSelection;

export const SUMMARY_OFFENSES = 3;

/** The offenses a card shows, in order. */
export function chargesFor(spec: ShareCardSpec, data: ShareData): ShareCharge[] {
  if (spec.card === 'offense') {
    const c = data.charges.find((x) => x.id === spec.chargeId);
    return c ? [c] : [];
  }
  return data.charges.slice(0, SUMMARY_OFFENSES);
}

/** An offense card whose offense is gone falls back to the summary. */
export function resolveCard(spec: ShareCardSpec, data: ShareData): ShareCardSpec {
  if (spec.card === 'offense' && !data.charges.some((c) => c.id === spec.chargeId)) return { card: 'summary' };
  return spec;
}

export function starred(c: Pick<ShareCharge, 'stat' | 'sample'>): string {
  return c.sample ? `${c.stat}*` : c.stat;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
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

/** Every copied post: the same opening and sign-off around what this one is about. */
export function postText(data: ShareData, about: readonly string[], sample: boolean): string {
  const opening = `Thrilled to share my GitHub Wrapped ${data.label}${data.handle ? ` (${data.handle})` : ''} 🚀`;
  const text = [opening, ...about.map(sentenceOf), SIGN_OFF].join(' ');
  return sample ? `${text}\n${SAMPLE_NOTE}` : text;
}

/**
 * The text copied with a card (`screens.ts` has the one for a slide): a humblebrag post (sarcastic-deck §4).
 *
 * "Thrilled to share my GitHub Wrapped 2026 (@octocat) 🚀 I'm The Undertaker, with a side of The Outlaw.
 * Shame score: 90 (Legendary Disaster). Key achievements: 57 ghost repos · 62% credit Claude ·
 * 12 rubber stamps*. New Year's resolution: Archive one repo a day until the grief passes.
 * Agree? #grateful #shipping"
 *
 * No year after "New Year's resolution": only the period label carries one.
 */
export function shareText(spec: ShareCardSpec, data: ShareData): string {
  const card = resolveCard(spec, data);
  const charges = chargesFor(card, data);
  const parts: string[] = [];
  if (card.card === 'offense') {
    const c = charges[0];
    parts.push(`Humbled to announce lowlight #${c.rank}: ${c.title} (${starred(c)}).`);
    parts.push(c.shareLine);
    parts.push(`I'm ${data.persona.name}.`);
  } else {
    parts.push(`I'm ${personaPhrase(data)}.`);
    parts.push(`Shame score: ${data.score} (${data.scoreLabel}).`);
    parts.push(charges.length ? `Key achievements: ${charges.map(starred).join(' · ')}.` : "Key achievements: none, which is the suspicious part.");
    parts.push(resolutionLine(data));
  }
  return postText(data, parts, charges.some((c) => c.sample));
}

/** The post that goes with the slideshow. Built like the others: no repo name, no quote. */
export function slideshowText(data: ShareData, pages: number): string {
  return postText(data, [
    `I put it on ${plural(pages, 'slide')}, because one humblebrag wasn't enough`,
    `I'm ${personaPhrase(data)}`,
    `Shame score: ${data.score} (${data.scoreLabel})`,
    'Swipe for the lowlights',
  ], false);
}

/** "2025–26" → "2025-26", "Mar–May 2026" → "mar-may-2026" */
export function labelSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'period';
}

/** github-wrapped-2026.pdf */
export function slideshowFilename(data: ShareData): string {
  return `github-wrapped-${labelSlug(data.label)}.pdf`;
}

/** github-wrapped-2026-summary.png, github-wrapped-2026-offense-ghost-towns.png */
export function shareFilename(spec: ShareCardSpec, data: ShareData): string {
  const card = resolveCard(spec, data);
  const name = card.card === 'offense' ? `offense-${card.chargeId}` : card.card;
  return `github-wrapped-${labelSlug(data.label)}-${name}.png`;
}
