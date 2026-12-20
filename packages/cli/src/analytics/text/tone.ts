/** Tone heuristics. STUB: signatures are the contract. */
export interface TemperResult {
  score: number;
  reasons: string[];       // e.g. ['profanity', 'caps', 'punctuation', 'phrase']
  profanityHits: number;
  isCaps: boolean;
  swears: string[];
}
/** Claude-spec temper weights (§2 detector 1). "Heated" when score >= 2 for Claude; gh uses >= 3. */
export function temperScore(text: string): TemperResult {
  void text;
  return { score: 0, reasons: [], profanityHits: 0, isCaps: false, swears: [] };
}
/** ALL-CAPS shouting check honoring the ACRONYMS allowlist. */
export function isShouting(text: string, minLetters = 12, ratio = 0.7): boolean { void text; void minLetters; void ratio; return false; }
export const ACRONYMS: Set<string> = new Set();
export const LGTM_RE = /^\s*(lgtm|looks good( to me)?|ship ?it|👍|:shipit:|:\+1:|approved?|nice|✅|🚀)[\s.!]*$/i;
/** "you're right", "good catch", "my bad", ... (gh concessions) */
export function isConcession(text: string): boolean { void text; return false; }
/** User self-correction at start of prompt or anywhere (Claude spec detector 2). */
export function isSelfCorrection(text: string): boolean { void text; return false; }
/** User telling the other party they were right. */
export function isYouWereRight(text: string): boolean { void text; return false; }
