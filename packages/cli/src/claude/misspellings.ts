/**
 * The words the user misspells in their Claude Code prompts, for the word cloud.
 *
 * Accuracy before recall. A word counts only when no word list knows it and exactly one everyday
 * English word is a single slip away (one letter added, dropped or changed, or two neighbours
 * swapped), or when it is in the hand-made TYPOS list. Anything that could be a name, jargon,
 * an abbreviation, code or a compound is left out.
 *
 * The output holds only the word and its fix, and the fix is always an everyday dictionary word.
 */
import type { Misspelling } from '../analytics/models';
import { redactSecrets } from '../analytics/aggregates/secrets';
import { COMMON_WORDS } from '../analytics/text/data/commonWords';
import { DEV_WORDS } from '../analytics/text/data/devWords';
import { hasProfanity } from '../analytics/text/profanity';
import { TYPOS, maskNonProse } from '../analytics/text/typos';
import { EVERYDAY_WORDS, LESS_COMMON_WORDS, RARE_WORDS } from './data/englishWords';
import { ALLOW, directoryWords, isSensitive, type GateContext } from './gate';
import type { HumanPrompt } from './models';
import { bump } from './text';
import { EXTRA_KNOWN_WORDS } from './vocabulary';

export const MAX_MISSPELLINGS = 60;
/** Shorter words have too many neighbours; only the hand-made list covers them. */
const MIN_LETTERS = 5;
/** From here on one odd letter is a slip whichever letter it is. */
const LONG_WORD = 8;

/** Product names, jargon, slang and loanwords that are one letter away from an everyday word. */
const NOT_MISSPELLINGS: ReadonlySet<string> = new Set(
  `alnum auctor automattic blamo botker chunked chunking cmder collab datgum designees expanden expiries expresso
  finalizers inlining interferens keyid lerp listhen lookin messaging minutos moize normalicy offre openid ordre
  passwd pglite prefilled prefills processar procfs programmeur projekt projet pydantic quicklz quora rando recalc
  refname reqwest resolv revolut serde significand slerp slerps statx syntac telus templated templating tween tweens
  valkey varint varints vimeo voxel voxels
  arrah boyard brakie camara bjorne dragorn mutuel raman vishal
  anyways altho pleez`
    .split(/\s+/)
    .filter(Boolean),
);

/** TYPOS entries that could just as well be another word ("achive": achieve or archive). */
const AMBIGUOUS_TYPOS: ReadonlySet<string> = new Set(
  `achive beign fiel lauch pased propery requets taks tets tset ture usre`.split(/\s+/),
);

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

const isDictionaryWord = (w: string): boolean => EVERYDAY_WORDS.has(w) || LESS_COMMON_WORDS.has(w);

function isKnown(w: string): boolean {
  return (
    isDictionaryWord(w) || RARE_WORDS.has(w) || COMMON_WORDS.has(w) || DEV_WORDS.has(w) ||
    EXTRA_KNOWN_WORDS.has(w) || ALLOW.has(w) || NOT_MISSPELLINGS.has(w)
  );
}

const NEIGHBOUR_KEYS: Record<string, string> = {
  q: 'wa', w: 'qeas', e: 'wrsd', r: 'etdf', t: 'ryfg', y: 'tugh', u: 'yihj', i: 'uojk', o: 'ipkl', p: 'ol',
  a: 'qwsz', s: 'awedzx', d: 'serfxc', f: 'drtgcv', g: 'ftyhvb', h: 'gyujbn', j: 'huiknm', k: 'jiolm', l: 'kop',
  z: 'asx', x: 'zsdc', c: 'xdfv', v: 'cfgb', b: 'vghn', n: 'bhjm', m: 'njk',
};
const SOUND_ALIKE = ['aeiouy', 'csz', 'ckq', 'gj', 'fv', 'dt', 'mn', 'bp'];

/** One letter typed for another: the next key along, or a letter that sounds the same. */
function isLikelySwap(typed: string, meant: string): boolean {
  return NEIGHBOUR_KEYS[meant].includes(typed) || SOUND_ALIKE.some((g) => g.includes(typed) && g.includes(meant));
}

const PREFIXES = ['un', 're', 'pre', 'sub', 'non', 'mis', 'dis', 'de', 'co', 'auto', 'multi', 'micro', 'mini', 'super', 'over', 'under', 'out', 'up', 'down', 'back', 'side', 'web'];
const SUFFIXES = [
  's', 'es', 'd', 'ed', 'r', 'rs', 'er', 'ers', 'ee', 'ees', 'ing', 'able', 'ness', 'ish', 'ify', 'less', 'ly', 'y',
  'js', 'fs', 'db', 'id', 'ids', 'os', 'ql',
];

/** A coinage from a known word ("redeployable", "worktree"), not a slip. */
function isBuiltFromKnownWords(w: string): boolean {
  if (PREFIXES.some((p) => w.startsWith(p) && w.length - p.length >= 3 && isKnown(w.slice(p.length)))) return true;
  if (SUFFIXES.some((s) => w.endsWith(s) && w.length - s.length >= 3 && isKnown(w.slice(0, -s.length)))) return true;
  // "optimise": British
  if (isKnown(w.replace(/is(e|es|ed|er|ers|ing|ation|ations)$/, 'iz$1'))) return true;
  // a doubled letter before the ending: "embedder"; a dropped g: "runnin", "checkins"
  const doubled = /^(.*([a-z]))\2(?:er|ers|ed|ing)$/.exec(w);
  if (doubled && isKnown(doubled[1])) return true;
  if (/ins?$/.test(w) && isKnown(w.replace(/s?$/, '') + 'g')) return true;
  // a missing space: "abug", "anerror"
  if (/^(?:a(?=[^aeiou])|an(?=[aeiou]))/.test(w) && isKnown(w.slice(w[1] === 'n' && /[aeiou]/.test(w[2]) ? 2 : 1))) return true;
  for (let i = 3; i <= w.length - 3; i++) if (isKnown(w.slice(0, i)) && isKnown(w.slice(i))) return true;
  return false;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** Every string one slip away from `w`. */
function slips(w: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i <= w.length; i++) {
    const head = w.slice(0, i);
    for (const c of LETTERS) out.add(head + c + w.slice(i));
    if (i === w.length) break;
    out.add(head + w.slice(i + 1));
    for (const c of LETTERS) out.add(head + c + w.slice(i + 1));
    if (i + 1 < w.length) out.add(head + w[i + 1] + w[i] + w.slice(i + 2));
  }
  out.delete(w);
  return out;
}

/** The everyday word `w` (lowercase) is a misspelling of, or undefined when it isn't one or it isn't certain. */
export function correct(w: string): string | undefined {
  if (isKnown(w)) return undefined;
  if (own(TYPOS, w)) {
    const fix = TYPOS[w];
    const common = fix.includes("'") ? ALLOW.has(fix) : EVERYDAY_WORDS.has(fix) || (fix.length < 4 && COMMON_WORDS.has(fix));
    return common && !AMBIGUOUS_TYPOS.has(w) ? fix : undefined;
  }
  if (!/^[a-z]+$/.test(w) || w.length < MIN_LETTERS || /(.)\1\1/.test(w) || isBuiltFromKnownWords(w)) return undefined;
  const near = [...slips(w)].filter((x) => isKnown(x) && !RARE_WORDS.has(x));
  if (near.length !== 1) return undefined;
  const fix = near[0];
  // people rarely get the first letter wrong; other words often differ there ("xcode", "code")
  const sameStart = w[0] === fix[0] || (w[0] === fix[1] && w[1] === fix[0]);
  if (!sameStart || fix.length < MIN_LETTERS || !EVERYDAY_WORDS.has(fix)) return undefined;
  // "acceso", "consola": another language, not a slip
  if (/[aiou]$/.test(w) && w.at(-1) !== fix.at(-1)) return undefined;
  // in a short word an unlikely swapped letter usually means another word ("vimeo", "serde")
  const changed = [...w].flatMap((c, i) => (c === fix[i] ? [] : [i]));
  const swapped = w.length === fix.length && changed.length === 1;
  if (swapped && w.length < LONG_WORD && !isLikelySwap(w[changed[0]], fix[changed[0]])) return undefined;
  return fix;
}

/** Punctuation prose may touch. Any other chunk is code, a path, a flag, a slug or a number. */
const PROSE_CHUNK_RE = /^[("'‘“]*([A-Za-z]+(?:['’][A-Za-z]+)*)[)"'’”.,;:!?…]*$/;

interface Tokens {
  /** words in running text, as typed */
  prose: string[];
  /** lowercase words seen inside code, paths, URLs, slugs and identifiers */
  code: string[];
}

export function tokenize(p: Pick<HumanPrompt, 'text' | 'chars'>): Tokens {
  // a prompt cut at the length limit may end in half a word
  const whole = p.chars > p.text.length ? p.text.replace(/\S+$/, '') : p.text;
  const text = redactSecrets(whole)
    .replace(/^\s*>.*$/gm, ' ')
    .replace(/"[^"\n]*"|“[^”\n]*”/g, ' ');
  const masked = maskNonProse(text);
  const prose: string[] = [];
  const code: string[] = [];
  for (const m of masked.matchAll(/\S+/g)) {
    const word = PROSE_CHUNK_RE.exec(m[0])?.[1];
    if (word && !/[a-z][A-Z]/.test(word)) prose.push(word);
    else code.push(...directoryWords(m[0]));
  }
  // what maskNonProse blanked out: compare with the original, position by position
  let hidden = '';
  for (let i = 0; i < text.length; i++) hidden += masked[i] === ' ' ? text[i] : ' ';
  code.push(...directoryWords(hidden));
  return { prose, code };
}

/** Misspelled words, most frequent first, then alphabetically; at most 60. Empty when there are none. */
export function findMisspellings(prompts: readonly HumanPrompt[], ctx: GateContext): Misspelling[] {
  const counts = new Map<string, number>();
  const capitalized = new Set<string>();
  const code = new Set<string>();
  for (const p of prompts) {
    const t = tokenize(p);
    for (const w of t.code) code.add(w);
    for (const raw of t.prose) {
      const w = raw.toLowerCase().replace(/’/g, "'");
      const lower = raw.slice(1) === raw.slice(1).toLowerCase();
      // a capital can mean a name, so a capitalized word only counts when it is a well-known typo ("Recieve")
      if (/^[a-z]/.test(raw) || (lower && own(TYPOS, w))) bump(counts, w);
      else capitalized.add(w);
    }
  }
  const out: Misspelling[] = [];
  for (const [word, count] of counts) {
    const fix = correct(word);
    if (!fix) continue;
    if (code.has(word) || capitalized.has(word) || ctx.properNouns.has(word)) continue;
    if (isSensitive(word) || isSensitive(fix) || hasProfanity(word) || hasProfanity(fix)) continue;
    if (redactSecrets(word) !== word) continue;
    out.push({ word, fix, count });
  }
  return out.sort((a, b) => b.count - a.count || (a.word < b.word ? -1 : 1)).slice(0, MAX_MISSPELLINGS);
}
