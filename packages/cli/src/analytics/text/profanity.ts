/**
 * Profanity helpers shared by the Claude + GitHub sources. No dependencies.
 *
 * Word list follows claude-spec §2 detector 1 (plus a few common variants).
 * Matching is whole-word and case-insensitive; stems marked with `*` below
 * accept any trailing letters ("fucking", "shitty", "damnit").
 */

/** Human-readable base list (stems). */
export const PROFANITY: string[] = [
  'fuck', 'motherfucker', 'shit', 'bullshit', 'horseshit', 'damn', 'dammit', 'goddamn', 'goddammit',
  'crap', 'crappy', 'wtf', 'wth', 'ffs', 'omfg', 'jfc', 'stfu', 'piss', 'bastard', 'asshole',
  'bitch', 'dumbass', 'jackass', 'fml', 'fck', 'fuk', 'fkn', 'fking',
];

/** Stems that accept any trailing word characters. */
const STEMS = ['f+u+c+k', 'motherfuck', 'shit', 'bullshit', 'damn', 'goddamn', 'piss', 'bastard', 'asshole', 'bitch'];
/** Exact words. */
const EXACT = [
  'horseshit', 'dammit', 'goddammit', 'crap', 'crappy', 'wtf', 'wth', 'ffs', 'omfg', 'jfc', 'stfu',
  'dumbass', 'jackass', 'fml', 'fck', 'fuk', 'fkn', 'fking', 'fcking', 'effing',
];

const SOURCE = `\\b(?:${STEMS.map((s) => `${s}[a-z]*`).join('|')}|${EXACT.join('|')})\\b`;

/** Fresh global regex each call (avoids shared lastIndex state). */
export function profanityRegex(): RegExp {
  return new RegExp(SOURCE, 'gi');
}

const TEST_RE = new RegExp(SOURCE, 'i');

export function hasProfanity(text: string): boolean {
  if (!text) return false;
  return TEST_RE.test(text);
}

/** Returns matched swears (lowercased, uncensored) in order of appearance. */
export function findSwears(text: string): string[] {
  if (!text) return [];
  const out: string[] = [];
  const re = profanityRegex();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out.push(m[0].toLowerCase());
  return out;
}

/**
 * Map a matched swear to a canonical root for counting ("fucking" -> "fuck",
 * "shitty" -> "shit"). Unknown words are returned lowercased.
 */
export function swearRoot(word: string): string {
  const w = word.toLowerCase();
  if (/^motherfuck/.test(w)) return 'motherfucker';
  if (/^f+u+c+k/.test(w) || ['fck', 'fuk', 'fkn', 'fking', 'fcking', 'effing'].includes(w)) return 'fuck';
  if (/^bullshit/.test(w)) return 'bullshit';
  if (/^shit/.test(w) || w === 'horseshit') return 'shit';
  if (/^goddam/.test(w)) return 'goddamn';
  if (/^damn/.test(w) || w === 'dammit') return 'damn';
  if (/^piss/.test(w)) return 'piss';
  if (/^bastard/.test(w)) return 'bastard';
  if (/^asshole/.test(w)) return 'asshole';
  if (/^bitch/.test(w)) return 'bitch';
  if (w === 'crappy') return 'crap';
  return w;
}

/** "fuck" -> "f**k": keep first and last letter. Words of <= 2 chars are fully kept. */
export function censorWord(word: string): string {
  const chars = Array.from(word);
  if (chars.length <= 2) return word;
  return chars[0] + '*'.repeat(chars.length - 2) + chars[chars.length - 1];
}

/** Censor every swear in free text. */
export function maskProfanity(text: string): string {
  if (!text) return text;
  return text.replace(profanityRegex(), (m) => censorWord(m));
}
