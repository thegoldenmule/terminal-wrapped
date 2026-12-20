/** Quote sanitizer used for every Receipt.quote. STUB. */
export interface SanitizeOptions { max?: number }
/**
 * redactSecrets -> strip <!-- --> comments & code fences/backticks -> ~/ for /home|Users/<name>/
 * -> mask emails "[email]" -> maskProfanity -> collapse whitespace -> truncate to max (140) with "…"
 */
export function sanitizeQuote(text: string, opts: SanitizeOptions = {}): string { void opts; return text; }
