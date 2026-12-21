/**
 * Testimony safety gate (roast-contract §5). A prompt is either quoted whole or not at all:
 * the gate rejects, it never redacts. Every rule is generic; no real names live here.
 */
import { redactSecrets } from '../analytics/aggregates/secrets';
import { COMMON_WORDS } from '../analytics/text/data/commonWords';
import { DEV_WORDS } from '../analytics/text/data/devWords';
import { PROFANITY, profanityRegex } from '../analytics/text/profanity';
import { TYPOS } from '../analytics/text/typos';
import type { ClaudeSession, HumanPrompt } from './models';
import { EXTRA_KNOWN_WORDS } from './vocabulary';

export type GateRule =
  | 'shape' // 1. typed, no image/paste, one line, 1-22 words, <= 120 chars
  | 'chars' // 2. URL, path, @, #, backtick, quote, angle bracket, 3+ digit number
  | 'secret' // 3. redactSecrets would change it
  | 'unknown-word' // 4. a word outside the known vocabularies
  | 'proper-noun' // 5. a word capitalized elsewhere or part of a project directory name
  | 'pronoun' // 6. a third person is being discussed
  | 'sensitive'; // 7. money, health, legal, employment, credentials, clients

export const GATE_RULES: readonly GateRule[] = ['shape', 'chars', 'secret', 'unknown-word', 'proper-noun', 'pronoun', 'sensitive'];

export const MAX_WORDS = 22;
export const MAX_CHARS = 120;

/** Greetings, interjections and contractions the word lists don't carry. */
export const ALLOW: ReadonlySet<string> = new Set(
  `hello hey hiya howdy thanks thx thanx pls plz bro bruh dude lord gosh geez jeez yikes welp meh nah
  oof sigh yeah yea yah okay okey alrighty nope hmmm hmmmm ummm uhh ahh argh grr ooh ohh whoops
  recommendation recommendations
  don't doesn't didn't isn't aren't wasn't weren't can't won't wouldn't shouldn't couldn't haven't hasn't
  hadn't i'm i've i'll i'd you're you've you'll you'd we're we've we'll we'd they're they've they'll
  that'll there're what're who're let's y'all ain't
  dont doesnt didnt isnt arent wasnt werent cant wont wouldnt shouldnt couldnt havent hasnt im ive
  youre youve youll thats whats lets`
    .split(/\s+/)
    .filter(Boolean),
);

const PROFANITY_SET = new Set(PROFANITY);

const FORBIDDEN_CHARS_RE = /[/\\@#`"“”<>]|\d{3,}/;
const URL_RE = /\bhttps?:|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|dev|app|ai|co|sh|me|xyz|gg|so|ly)\b/i;
const PRONOUN_RE = /\b(he|she|him|his|her|hers)\b/i;
const SENSITIVE_RE = new RegExp(
  `\\b(?:${[
    'money', 'monies', 'salary', 'salaries', 'invoices?', 'invoic(?:ed|ing)', 'banks?', 'banking',
    'health', 'healthy', 'doctors?', 'sick', 'sickness', 'therapy', 'therapist', 'legal', 'lawyers?', 'lawsuits?',
    'fired', 'hire', 'hires', 'hired', 'hiring', 'divorce', 'divorced', 'passwords?', 'accounts?', 'logins?',
    'tokens?', 'secrets?', 'credentials?', 'clients?', 'customers?',
  ].join('|')})\\b`,
  'i',
);

/** Word tokens: letters with inner apostrophes ("don't"), so "it's" stays one token. */
const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

export function gateTokens(text: string): string[] {
  return text.match(WORD_RE) ?? [];
}

/** lowercased, curly apostrophe straightened, possessive 's stripped */
export function canonicalWord(word: string): string {
  return word.toLowerCase().replace(/’/g, "'").replace(/'s$/, '');
}

function letterCount(w: string): number {
  return w.replace(/[^a-z]/gi, '').length;
}

/** In one of the vocabularies rule 4 accepts. */
export function isKnownWord(w: string): boolean {
  if (COMMON_WORDS.has(w) || DEV_WORDS.has(w) || EXTRA_KNOWN_WORDS.has(w) || ALLOW.has(w)) return true;
  if (PROFANITY_SET.has(w) || Object.prototype.hasOwnProperty.call(TYPOS, w)) return true;
  // inflected swears ("fucking", "shitty") are profanity too
  const re = profanityRegex();
  const m = re.exec(w);
  return !!m && m[0].length === w.length;
}

/** Words written with a capital mid-sentence ("ask Dana about it"). Lowercased. */
export function capitalizedMidSentence(text: string): string[] {
  const out: string[] = [];
  const re = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const w = m[0];
    if (!/^[A-Z]/.test(w)) continue;
    const before = text.slice(0, m.index).replace(/\s+$/, '');
    // sentence start: beginning of text, or after . ! ? : or a newline
    if (before === '' || /[.!?:\n]$/.test(before) || /\n\s*$/.test(text.slice(0, m.index))) continue;
    out.push(canonicalWord(w));
  }
  return out;
}

/** "-Users-me-acmeCorp_portal.v2" -> ["users", "me", "acme", "corp", "portal", "v"] */
export function directoryWords(name: string): string[] {
  return name
    .split(/[-_./\\\s]+/)
    .flatMap((part) => part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(' '))
    .map((w) => w.replace(/[^A-Za-z]/g, '').toLowerCase())
    .filter((w) => w.length > 0);
}

export interface GateContext {
  /** rule 5: words outside COMMON_WORDS seen capitalized mid-sentence or in a project directory name */
  properNouns: ReadonlySet<string>;
}

/** Build rule 5's vocabulary from every prompt and every project directory in the run. */
export function buildGateContext(sessions: readonly ClaudeSession[]): GateContext {
  const raw = new Set<string>();
  for (const s of sessions) {
    const dirs = new Set<string>();
    if (s.cwd) dirs.add(s.cwd);
    for (const m of s.messages) {
      dirs.add(m.projectDir);
      if (m.cwd) dirs.add(m.cwd);
    }
    for (const d of dirs) for (const w of directoryWords(d)) raw.add(w);
    for (const p of s.prompts) for (const w of capitalizedMidSentence(p.text)) raw.add(w);
  }
  const properNouns = new Set<string>();
  for (const w of raw) if (!COMMON_WORDS.has(w)) properNouns.add(w);
  return { properNouns };
}

type GateInput = Pick<HumanPrompt, 'text' | 'source' | 'hasImage' | 'hasPaste'>;

/** Every rule the prompt fails, in rule order. Empty when it may be quoted. */
export function gateFailures(p: GateInput, ctx: GateContext): GateRule[] {
  const fails: GateRule[] = [];
  const text = p.text.trim();
  const words = text ? text.split(/\s+/).length : 0;
  if (p.source !== 'typed' || p.hasImage || p.hasPaste || /[\r\n]/.test(text) || words < 1 || words > MAX_WORDS || text.length > MAX_CHARS) {
    fails.push('shape');
  }
  if (FORBIDDEN_CHARS_RE.test(text) || URL_RE.test(text)) fails.push('chars');
  if (redactSecrets(text) !== text) fails.push('secret');
  const tokens = gateTokens(text).map(canonicalWord);
  if (tokens.some((w) => letterCount(w) >= 3 && !isKnownWord(w))) fails.push('unknown-word');
  if (tokens.some((w) => ctx.properNouns.has(w))) fails.push('proper-noun');
  if (PRONOUN_RE.test(text)) fails.push('pronoun');
  if (SENSITIVE_RE.test(text)) fails.push('sensitive');
  return fails;
}

/** Rule 7 on its own, for text that isn't a whole prompt. */
export function isSensitive(text: string): boolean {
  return SENSITIVE_RE.test(text);
}

/** The first rule the prompt fails, or null when it may be quoted. */
export function gateReason(p: GateInput, ctx: GateContext): GateRule | null {
  return gateFailures(p, ctx)[0] ?? null;
}

export function isEligible(p: GateInput, ctx: GateContext): boolean {
  return gateReason(p, ctx) === null;
}
