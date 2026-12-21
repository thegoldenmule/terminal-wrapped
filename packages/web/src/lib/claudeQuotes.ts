/**
 * Pure timing and list logic for the Claude slides that show more than one prompt:
 * the poster's carousel (A), the chat thread (B) and the terminal log of calls to Human (C).
 * The chat's work thread (B with `Sighting.tally`): each prompt answered by a block of tool calls,
 * then the tally.
 */

import type { Sighting, SightingTally } from '../api/types.ts';

/** Every prompt the slide may show: `quotes`, else the single `quote`, else none (--no-quotes). */
export function sightingQuotes(s: Pick<Sighting, 'quote' | 'quotes'>): string[] {
  if (s.quotes && s.quotes.length) return s.quotes;
  return s.quote ? [s.quote] : [];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Carousel: how long a quote stays up, scaled to reading length. 2.5s + 60ms a character, 3–9s. */
export function carouselMs(text: string): number {
  return clamp(2500 + 60 * Array.from(text).length, 3000, 9000);
}

/** Wraps an index into 0..n-1 (both directions). */
export function wrapIndex(i: number, n: number): number {
  return n > 0 ? ((i % n) + n) % n : 0;
}

/** Chat thread: the pause before the next bubble, 0.9–1.4s, a little longer after a longer one. */
export function bubbleGapMs(text: string): number {
  return 900 + clamp(10 * Array.from(text).length, 0, 500);
}

/** Terminal log: the pause before the next call to Human, 0.7–1.2s. */
export function terminalGapMs(text: string): number {
  return 700 + clamp(10 * Array.from(text).length, 0, 500);
}

/** How long "Claude is typing…" shows before the reply. */
export const TYPING_MS = 1400;

/**
 * The chat thread's steps. Step k (1..n) shows k bubbles; step n+1 adds "Claude is typing…";
 * step n+2 the reply. delays[k] is the wait before step k+1. The first bubble is there at once;
 * with one prompt so is the typing indicator (the single-bubble behaviour).
 */
export function chatDelays(quotes: readonly string[]): number[] {
  const n = Math.max(1, quotes.length); // none (--no-quotes): one withheld bubble
  const out = [0];
  for (let i = 0; i < n - 1; i++) out.push(bubbleGapMs(quotes[i]));
  out.push(n === 1 ? 0 : bubbleGapMs(quotes[n - 1]));
  out.push(TYPING_MS);
  return out;
}

/** Terminal log: the extra pause before a closing line that is the punchline (The Trained Human). */
export const PUNCHLINE_BEAT_MS = 700;

/**
 * The terminal's steps. Step k (1..n) shows k entries; step n+1 adds Claude's line, after an extra
 * `beatMs`. One entry is there at once, and so is the line unless there is a beat.
 */
export function terminalDelays(quotes: readonly string[], beatMs = 0): number[] {
  const n = quotes.length;
  if (n <= 1) return [0, beatMs];
  const out = [0];
  for (const q of quotes) out.push(terminalGapMs(q));
  out[n] += beatMs;
  return out;
}

/** The step a sequence starts at: every leading zero delay is skipped, so nothing flashes. */
export function firstStep(delays: readonly number[]): number {
  let i = 0;
  while (i < delays.length && delays[i] <= 0) i++;
  return i;
}

// ------------------------------------------------------------ work thread (B with a tally)

export interface WorkEntry {
  text: string;
  toolCalls: number;
}

/** `quotes` paired with `quoteToolCalls`, index for index; [] unless both are there and line up. */
export function workEntries(s: Pick<Sighting, 'quotes' | 'quoteToolCalls'>): WorkEntry[] {
  const q = s.quotes ?? [];
  const t = s.quoteToolCalls ?? [];
  if (!q.length || q.length !== t.length) return [];
  return q.map((text, i) => ({ text, toolCalls: Math.max(0, t[i]) }));
}

/** Smallest work block, as a percentage of the thread's width, so its label always fits. */
export const MIN_WORK_PCT = 30;

/** A work block's width: its tool calls against the thread's largest, MIN_WORK_PCT–100, whole percent. */
export function workWidthPct(toolCalls: number, max: number): number {
  if (max <= 0) return 100;
  return clamp(Math.round((100 * toolCalls) / max), MIN_WORK_PCT, 100);
}

/** Tool calls per word, rounded; one decimal when that would round to 0. */
export function callsPerWord(t: Pick<SightingTally, 'words' | 'toolCalls'>): number {
  const r = t.toolCalls / Math.max(1, t.words);
  return r >= 0.5 ? Math.round(r) : Math.round(r * 10) / 10;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const plural = (n: number, one: string, many: string) => `${fmt(n)} ${n === 1 ? one : many}`;

/** The punchline, three lines, numbers in **bold**. */
export function tallyLines(t: SightingTally): [string, string, string] {
  const per = callsPerWord(t);
  return [
    t.count === 1 ? 'You did this **once**.' : `You did this **${fmt(t.count)}** times.`,
    `**${plural(t.words, 'word', 'words')}** from you. **${plural(t.toolCalls, 'tool call', 'tool calls')}** from Claude.`,
    `That's **${fmt(per)}** tool ${per === 1 ? 'call' : 'calls'} per word.`,
  ];
}

/** The punchline as one plain sentence, for the aria label. */
export function tallyLabel(t: SightingTally): string {
  return tallyLines(t).map((l) => l.replace(/\*\*/g, '')).join(' ');
}

/** Pause after a prompt before its work block, and after a block (its count-up included) before the next prompt. */
export const PROMPT_TO_WORK_MS = 550;
export const WORK_TO_NEXT_MS = 1150;

/**
 * The work thread's steps. Step k (1..2n) shows k items, prompt and work block alternating;
 * step 2n+1 adds the tally. The first prompt is there at once; with no entries, so is the tally.
 */
export function workDelays(n: number): number[] {
  const out = [0];
  for (let i = 1; i <= 2 * n; i++) out.push(i % 2 ? PROMPT_TO_WORK_MS : WORK_TO_NEXT_MS);
  return out;
}
