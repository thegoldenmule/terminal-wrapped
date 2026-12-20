/**
 * Detects CLI-masked profanity (first letter, `*`s, last 1-3 letters: `f**k`, `w*f`, `b******t`).
 */

export const BLEEP_RE = /\b[a-z]\*+[a-z]{1,3}\b/gi;

export type BleepSegment = { text: string; bleep: boolean };

export function splitBleeps(s: string): BleepSegment[] {
  if (!s) return [];
  const out: BleepSegment[] = [];
  const re = new RegExp(BLEEP_RE.source, BLEEP_RE.flags);
  let cursor = 0;
  for (const m of s.matchAll(re)) {
    const start = m.index ?? 0;
    if (start > cursor) out.push({ text: s.slice(cursor, start), bleep: false });
    out.push({ text: m[0], bleep: true });
    cursor = start + m[0].length;
  }
  if (cursor < s.length) out.push({ text: s.slice(cursor), bleep: false });
  return out;
}
