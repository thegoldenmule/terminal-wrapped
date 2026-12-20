/**
 * Typo detection shared by Claude + GitHub sources. No dependencies.
 * STUB: signatures are the contract; bodies filled by the shared-text task.
 */
export interface TypoHit { typo: string; fix: string; index: number }

/** Curated common-typo map (lowercase typo -> correction), ~200 entries. */
export const TYPOS: Record<string, string> = {};

/** Whole-word, case-insensitive lookup against TYPOS. Skips `code` spans, fenced blocks, URLs, paths. */
export function findTypos(text: string): TypoHit[] {
  void text;
  return [];
}

/**
 * Own-vocabulary near-miss detection (Claude spec §2 detector 6b).
 * @param freq word -> frequency over the user's whole corpus (lowercase, ^[a-z]{4,}$ tokens)
 * @returns map of candidate typo -> suggested correction
 */
export function findNearMissTypos(freq: Map<string, number>): Map<string, string> {
  void freq;
  return new Map();
}

/** Damerau-Levenshtein distance with early exit above `max`. Returns max+1 if exceeded. */
export function boundedDamerauLevenshtein(a: string, b: string, max = 1): number {
  void a; void b;
  return max + 1;
}

/** Doubled words like "the the" (excluding legit ones like "that that", "had had"). */
export function findDoubledWords(text: string): string[] {
  void text;
  return [];
}
