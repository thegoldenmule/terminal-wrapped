/**
 * Claude-specific text helpers: wrapper stripping, prompt normalization,
 * canonical vague/ack phrase sets, fuzzy comparison, formatting.
 */

/** Remove harness-injected spans and UI placeholders from a user message. */
export function stripWrappers(text: string): string {
  return text
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '')
    .replace(/<(ide_[a-z_]+)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/\[Image #\d+\]/g, '')
    .replace(/\[Pasted text #\d+[^\]]*\]/g, '')
    .trim();
}

/** lowercase, collapse whitespace, strip surrounding quotes and trailing .!? */
export function normalizePrompt(text: string): string {
  let s = text.toLowerCase().replace(/\s+/g, ' ').trim();
  s = s.replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '');
  s = s.replace(/[.!?,;:\s]+$/g, '');
  s = s.replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim();
  // "..." alone or "?" alone should survive as a canonical vague phrase
  if (s === '' && /^[\s.?!]+$/.test(text) && text.trim() !== '') {
    const t = text.trim();
    if (/^\?+$/.test(t)) return '?';
    if (/^\.{2,}$/.test(t)) return '...';
  }
  return s;
}

export const VAGUE: ReadonlySet<string> = new Set([
  'fix it', 'fix', 'fix this', 'fix that', 'fix pls', 'fix it pls', 'fix it please', 'please fix',
  'continue', 'go', 'go on', 'keep going', 'do it', 'try again', 'again', 'retry',
  'still broken', "doesn't work", 'doesnt work', "it doesn't work", 'it doesnt work', 'not working',
  'still not working', "still doesn't work", 'broken', 'same error', 'same issue', 'same problem',
  'why', '?', 'help', 'make it work', 'what', 'huh', 'hmm', '...', 'wat', 'wtf', 'idk', 'nope',
]);

export const ACK: ReadonlySet<string> = new Set([
  'yes', 'y', 'yep', 'yup', 'yeah', 'yea', 'yah', 'ya', 'yess', 'yesss', 'ok', 'okay', 'k', 'kk', 'sure', 'go ahead', 'do it', 'lgtm',
  'ship it', 'sounds good', 'approved', 'proceed', '1', 'yes please', 'ok go', 'ok do it', 'yes do it',
  'go for it', 'perfect', 'great', 'cool', 'nice',
]);

export function isVagueOrAck(normalized: string): boolean {
  return VAGUE.has(normalized) || ACK.has(normalized);
}

export function countWords(text: string): number {
  const m = text.match(/\S+/g);
  return m ? m.length : 0;
}

/** Plain Levenshtein distance (two-row DP). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array<number>(b.length + 1);
  let cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/** 1 - distance / maxLen over the first `limit` chars. */
export function similarity(a: string, b: string, limit = 200): number {
  const x = a.slice(0, limit);
  const y = b.slice(0, limit);
  const max = Math.max(x.length, y.length);
  if (max === 0) return 1;
  return 1 - levenshtein(x, y) / max;
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max);
}

/** YYYY-MM-DD in local time (matches analytics/aggregates/timeseries.ts). */
export function localDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** "4:47 AM" in local time. */
export function localClock(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** 2_400_000 -> "2.4M" */
export function compact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1e4) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return fmt(n);
}

export function round(n: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${fmt(n)} ${n === 1 ? one : many}`;
}

/**
 * Make an interpolated value safe inside `**bold**` copy: no HTML/markdown, and
 * `*` runs survive only inside a word (masked swears like "f**k", which the UI's
 * parseBold treats as literal and renders as a bleep).
 */
export function boldSafe(s: string): string {
  return s
    .replace(/[<>`]/g, '')
    .replace(/\*+/g, (run, off: number, str: string) =>
      /[A-Za-z0-9]/.test(str[off - 1] ?? '') && /[A-Za-z0-9]/.test(str[off + run.length] ?? '') ? run : '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Count occurrences into a map. */
export function bump<K>(m: Map<K, number>, k: K, by = 1): void {
  m.set(k, (m.get(k) ?? 0) + by);
}

/** Sorted top-N of a count map; ties broken by key for determinism. */
export function topN<K extends string | number>(m: Map<K, number>, n: number): { key: K; count: number }[] {
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}
