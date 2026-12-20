/** AI co-author detection on a single commit message. */
import { isAiCoauthor, parseCoAuthors } from '../../analytics/text';

export function isAiCommit(message: string): { ai: boolean; names: string[] } {
  let names: string[] = [];
  try {
    names = parseCoAuthors(message)
      .filter((c) => isAiCoauthor(c))
      .map((c) => c.name.replace(/\s+\d+(\.\d+)*$/, '').trim() || c.email);
  } catch {
    names = [];
  }
  const generated = /🤖 Generated with/i.test(message);
  if (!names.length && generated) {
    const m = /Generated with \[?([A-Za-z][\w .-]{1,30}?)\]?(\(|\s*$|\n)/.exec(message);
    names = [m ? m[1].trim() : 'AI'];
  }
  return { ai: names.length > 0, names };
}
