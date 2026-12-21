/**
 * Pure timing and list logic for the Claude slides that show more than one prompt:
 * the poster's carousel (A), the chat thread (B) and the terminal log of calls to Human (C).
 */

import type { Sighting } from '../api/types.ts';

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

/** The terminal's steps. Step k (1..n) shows k entries; step n+1 adds Claude's line. One entry: all at once. */
export function terminalDelays(quotes: readonly string[]): number[] {
  const n = quotes.length;
  if (n <= 1) return [0, 0];
  const out = [0];
  for (const q of quotes) out.push(terminalGapMs(q));
  return out;
}

/** The step a sequence starts at: every leading zero delay is skipped, so nothing flashes. */
export function firstStep(delays: readonly number[]): number {
  let i = 0;
  while (i < delays.length && delays[i] <= 0) i++;
  return i;
}

/** "3 calls to Human" */
export function humanCalls(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'call' : 'calls'} to Human`;
}
