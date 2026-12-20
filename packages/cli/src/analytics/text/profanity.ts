/** Profanity helpers. STUB: signatures are the contract. */
export const PROFANITY: string[] = [];
export function hasProfanity(text: string): boolean { void text; return false; }
/** Returns matched swears (lowercased, uncensored) in order of appearance. */
export function findSwears(text: string): string[] { void text; return []; }
/** "fuck" -> "f**k": keep first and last letter. */
export function censorWord(word: string): string { return word; }
/** Censor every swear in free text. */
export function maskProfanity(text: string): string { return text; }
