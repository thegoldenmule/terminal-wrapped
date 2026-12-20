/**
 * Safe `**bold**` parser (replaces raw HTML injection). Output is plain text segments.
 *
 * Rules:
 * - Scan for runs of `*`.
 * - A run is a delimiter iff its length is exactly 2 AND it is not sandwiched between two
 *   word characters ([A-Za-z0-9] on both sides). Every other run is literal (e.g. masked swears `f**k`).
 * - Delimiters toggle bold. A final unclosed delimiter is re-emitted as a literal `**`.
 */

export type RichSegment = { text: string; bold: boolean };

const WORD = /[A-Za-z0-9]/;

export function parseBold(s: string): RichSegment[] {
  if (!s) return [];

  // Pass 1: find delimiter positions.
  const delimiters: number[] = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] !== '*') {
      i++;
      continue;
    }
    let j = i;
    while (j < s.length && s[j] === '*') j++;
    const len = j - i;
    if (len === 2) {
      const before = i > 0 ? s[i - 1] : '';
      const after = j < s.length ? s[j] : '';
      const sandwiched = WORD.test(before) && WORD.test(after);
      if (!sandwiched) delimiters.push(i);
    }
    i = j;
  }
  // An unclosed final delimiter is literal.
  if (delimiters.length % 2 === 1) delimiters.pop();

  // Pass 2: split on delimiters, toggling bold.
  const segments: RichSegment[] = [];
  const push = (text: string, bold: boolean) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last && last.bold === bold) last.text += text;
    else segments.push({ text, bold });
  };
  let cursor = 0;
  let bold = false;
  for (const pos of delimiters) {
    push(s.slice(cursor, pos), bold);
    bold = !bold;
    cursor = pos + 2;
  }
  push(s.slice(cursor), bold);
  return segments;
}
