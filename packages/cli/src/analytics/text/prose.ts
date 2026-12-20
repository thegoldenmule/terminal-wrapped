/**
 * Prose cleanup (claude-spec §1 "Shared text helpers"). No dependencies.
 *
 * cleanProse() strips everything that is not human prose so that typo/tone detectors
 * don't fire on code, logs, URLs or paths. It is idempotent.
 */

const MAX_INPUT = 20_000;
const MAX_OUTPUT = 1500;

const FENCE_RE = /(```|~~~)[\s\S]*?(\1|$)/g;
const INLINE_CODE_RE = /`[^`\n]*`?/g;
const URL_RE = /\b(?:https?|ftp|file|ssh|git):\/\/[^\s<>"')\]]+|\bwww\.[^\s<>"')\]]+/gi;
const EMAIL_RE = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;
const TIMESTAMP_RE = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|\b\d{2}:\d{2}:\d{2}\b/;

function isLogLine(line: string): boolean {
  if (/^(?: {4,}|\t)\S/.test(line)) return true;
  const t = line.trimStart();
  if (t.startsWith('>') || t.startsWith('$ ')) return true;
  if (/^(Error|Traceback|File ")/.test(t)) return true;
  // stack frames: "at foo (file.js:1:2)" / "at file.js:10"
  if (/^at\s+\S+.*(\(|:\d+)/.test(t)) return true;
  if (TIMESTAMP_RE.test(t)) return true;
  return false;
}

function isPathOrFileToken(tok: string): boolean {
  // strip surrounding punctuation/quotes for the test
  const t = tok.replace(/^[("'[{<]+|[)"'\]}>,;:!?]+$/g, '');
  if (!t) return false;
  if (t.includes('/') || t.includes('\\')) return true;
  if (t.startsWith('~') || t.startsWith('./') || t.startsWith('../')) return true;
  // file.ext, dotted identifiers (foo.bar, a.b.c)
  if (/^[\w-]+(?:\.[\w-]+)+\.?$/.test(t) && /\.[A-Za-z0-9_-]+\.?$/.test(t) && !/^\w\.(\w\.)+$/.test(t)) {
    // keep abbreviations like "e.g." / "i.e."
    return true;
  }
  return false;
}

/** Strip code fences, inline code, URLs, emails, paths, file.ext, @mentions, #123, log-ish lines; cap 1500 chars. */
export function cleanProse(text: string): string {
  if (!text) return '';
  let s = text.length > MAX_INPUT ? text.slice(0, MAX_INPUT) : text;
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(FENCE_RE, ' ');
  s = s.replace(INLINE_CODE_RE, ' ');
  s = s.replace(URL_RE, ' ');
  s = s.replace(EMAIL_RE, ' ');

  const lines = s.split('\n').filter((line) => !isLogLine(line));
  const cleanedLines = lines.map((line) =>
    line
      .split(/(\s+)/)
      .map((tok) => {
        if (/^\s+$/.test(tok) || tok === '') return tok;
        if (/^@[\w-]/.test(tok)) return '';
        if (/^#\d+\b/.test(tok)) return '';
        if (isPathOrFileToken(tok)) return '';
        return tok;
      })
      .join('')
      .replace(/[ \t]{2,}/g, ' ')
      .trim(),
  );

  let out = cleanedLines.filter((l) => l.length > 0).join('\n').trim();
  if (out.length > MAX_OUTPUT) out = out.slice(0, MAX_OUTPUT);
  return out;
}

/**
 * Lowercase ^[a-z']+ word tokens from cleaned prose. Calls cleanProse() itself
 * (idempotent, so passing already-cleaned text is fine).
 */
export function wordTokens(text: string): string[] {
  const cleaned = cleanProse(text);
  if (!cleaned) return [];
  const raw = cleaned.toLowerCase().match(/[a-z’']+/g) ?? [];
  const out: string[] = [];
  for (const r of raw) {
    const w = r.replace(/’/g, "'").replace(/^'+|'+$/g, '');
    if (w) out.push(w);
  }
  return out;
}

/**
 * Tokens eligible for own-vocabulary near-miss typo detection (claude-spec §2 detector 6b):
 * lowercase ^[a-z]{4,}$ words from cleaned prose, skipping tokens that were camelCase,
 * snake_case, ALLCAPS or contained digits in the original, and capitalized words
 * mid-sentence (likely proper nouns).
 */
export function typoCandidateTokens(text: string): string[] {
  const cleaned = cleanProse(text);
  if (!cleaned) return [];
  const out: string[] = [];
  const re = /[A-Za-z0-9_’'-]+|[.!?\n]/g;
  let sentenceStart = true;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const tok = m[0];
    if (tok === '.' || tok === '!' || tok === '?' || tok === '\n') {
      sentenceStart = true;
      continue;
    }
    const atStart = sentenceStart;
    sentenceStart = false;
    // sentence-ending punctuation glued to the next char is handled by the alternation above
    const word = tok.replace(/^['’-]+|['’-]+$/g, '');
    if (!/^[A-Za-z]{4,}$/.test(word)) continue; // digits, underscores, hyphens, apostrophes
    if (/^[A-Z]+$/.test(word)) continue; // ALLCAPS
    if (/[a-z][A-Z]/.test(word)) continue; // camelCase
    if (/^[A-Z]/.test(word) && !atStart) continue; // proper noun mid-sentence
    out.push(word.toLowerCase());
  }
  return out;
}
