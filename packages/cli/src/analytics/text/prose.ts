/** Prose cleanup (Claude spec §1 text.ts cleanProse). STUB. */
/** Strip code fences, inline code, URLs, emails, paths, file.ext, @mentions, #123, log-ish lines; cap 1500 chars. */
export function cleanProse(text: string): string { return text; }
/** lowercase ^[a-z']+ word tokens from cleaned prose */
export function wordTokens(text: string): string[] { void text; return []; }
