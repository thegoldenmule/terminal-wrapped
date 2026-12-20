/** Quote sanitizer used for every Receipt.quote. No dependencies. */
import { redactSecrets } from '../aggregates/secrets';
import { maskProfanity } from './profanity';

export interface SanitizeOptions { max?: number }

const EMAIL_RE = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;
/** /home/<name>/, /Users/<name>/, C:\Users\<name>\ -> ~/ */
const HOME_RE = /(?:[A-Za-z]:)?[\\/](?:home|Users)[\\/][^\\/\s]+(?:[\\/]|(?=\s|$))/g;

/**
 * Truncate to at most `max` characters (code points) including the trailing "…".
 */
export function truncateQuote(text: string, max = 140): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return chars.slice(0, Math.max(0, max - 1)).join('').trimEnd() + '…';
}

/**
 * redactSecrets -> strip <!-- --> comments & code fences/backticks -> ~/ for /home|Users/<name>/
 * -> mask emails "[email]" -> maskProfanity -> collapse whitespace -> truncate to max (140) with "…"
 *
 * Fenced code blocks are dropped entirely; inline `code` keeps its text but loses the backticks.
 */
export function sanitizeQuote(text: string, opts: SanitizeOptions = {}): string {
  const max = opts.max ?? 140;
  if (!text) return '';
  let s = text.length > 20_000 ? text.slice(0, 20_000) : text;
  s = redactSecrets(s);
  s = s.replace(/<!--[\s\S]*?(?:-->|$)/g, ' ');
  s = s.replace(/(```|~~~)[\s\S]*?(?:\1|$)/g, ' ');
  s = s.replace(/`+/g, '');
  s = s.replace(HOME_RE, '~/');
  s = s.replace(EMAIL_RE, '[email]');
  s = maskProfanity(s);
  s = s.replace(/\s+/g, ' ').trim();
  return truncateQuote(s, max);
}
