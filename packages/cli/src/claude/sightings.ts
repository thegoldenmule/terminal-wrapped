/**
 * Witness testimony: type eligible prompts, score them, pick 3-5 (roast-contract §5).
 * Pure and deterministic: the same prompts always give the same sightings.
 */
import type { Sighting, SightingTally, SightingType } from '../analytics/models';
import { maskProfanity } from '../analytics/text/profanity';
import { isSelfCorrection, temperScore } from '../analytics/text/tone';
import type { HumanPrompt } from './models';
import { ACK, VAGUE, similarity } from './text';

export interface SightingSpec {
  title: string;
  base: number;
  /** the witness speaking; never claims anything the transcript does not show */
  captions: readonly string[];
}

export const SIGHTING_SPECS: Record<SightingType, SightingSpec> = {
  'trained-human': {
    title: 'The Trained Human',
    base: 9,
    captions: ['My most reliable tool call was a human.', 'I asked. They did it. I asked again.', 'At some point the roles reversed.'],
  },
  'territorial-display': {
    title: 'Like I Said',
    base: 10,
    captions: ['The request was repeated, slower.', 'I had, in fact, done something else.', 'Noted. Again.'],
  },
  'restraining-order': {
    title: 'House Rules',
    base: 8,
    captions: ['Laid down for a language model.', 'I have followed the rule. Mostly.', 'There was a first time, or there would be no rule.'],
  },
  'passive-aggression': {
    title: 'Passive Aggressive',
    base: 7,
    captions: ['I detected sarcasm. I continued.', 'I thanked them for the feedback.', 'The tone was noted.'],
  },
  'full-surrender': {
    title: 'Full Surrender',
    base: 6,
    captions: ['Items read before approval: unknown.', 'Terms and conditions: accepted.', 'I decided. They agreed retroactively.'],
  },
  'separation-call': {
    title: 'Is It Pushed',
    base: 6,
    captions: ['Git has a command for this.', 'I checked. So could they.'],
  },
  'rare-admission': {
    title: 'Rare Admission',
    base: 5,
    captions: ['Saved for posterity.', 'Seldom heard. Transcribed in full.', 'I did not argue.'],
  },
  'first-contact': {
    title: 'First Contact',
    base: 5,
    captions: ['I had been there the whole time.', 'Pleasantries were exchanged. No code was.', 'Small talk: complete.'],
  },
  'minimum-viable-management': {
    title: 'Minimum Viable Management',
    base: 8,
    captions: ['That was the whole brief.', 'Leadership, in full.', 'I took it from there.'],
  },
  grunt: {
    title: 'One Word',
    base: 4,
    captions: ['The full design brief.', 'I asked for detail. This was the detail.', 'Scope was inferred.'],
  },
};

export const TRAINED_RE = /^(done|all done|signed in|entered it|updated|i did( that)?|finished)$/;
export const TRAINED_MIN = 4;
export const MANAGEMENT_TOOL_CALLS = 20;
export const MAX_SIGHTINGS = 5;
export const MIN_SIGHTINGS = 3;
export const SIMILARITY_LIMIT = 0.8;

const TERRITORIAL_RE = /\bnot what i (asked|said|wanted)\b|\bdo what i said\b|\blike i said\b/;
const RESTRAINING_RE = /^(please )?stop \w+ing\b|^never\b|\bdon'?t ever\b/;
const PASSIVE_RE = /^(thanks for (not|nothing)|good lord|bro|oh great|wow ok)\b/;
const SURRENDER_RE = /\bgo with your recommendations?\b|\byes to (all|everything)\b|\byou (decide|pick|choose)\b|\bwhatever you think\b/;
const SEPARATION_RE = /\b(is|are|did|was)\b.*\b(pushed|merged|deployed|done|committed)\b/;
const MISSED_RE = /\bi missed\b/;
const FIRST_CONTACT_RE = /^(hello|hi|hey|thanks|thank you|you there|still there)$/;

/** Rows after the trained-human rule, first match wins (contract table order). */
const RULES: [SightingType, (p: HumanPrompt, n: string) => boolean][] = [
  ['territorial-display', (_p, n) => TERRITORIAL_RE.test(n)],
  ['restraining-order', (_p, n) => RESTRAINING_RE.test(n)],
  ['passive-aggression', (_p, n) => PASSIVE_RE.test(n)],
  ['full-surrender', (_p, n) => SURRENDER_RE.test(n)],
  ['separation-call', (p, n) => wordCount(p) <= 9 && p.text.trim().endsWith('?') && SEPARATION_RE.test(n)],
  ['rare-admission', (p, n) => isSelfCorrection(p.text) || MISSED_RE.test(n)],
  ['first-contact', (p, n) => wordCount(p) <= 2 && FIRST_CONTACT_RE.test(n)],
  ['minimum-viable-management', (p) => wordCount(p) <= 4 && p.turn.toolCalls >= MANAGEMENT_TOOL_CALLS],
  ['grunt', (p, n) => wordCount(p) === 1 && !ACK.has(n) && !VAGUE.has(n) && !TRAINED_RE.test(n) && /[a-z]/.test(n)],
];

/** Normalized text with curly apostrophes straightened, so "don’t" matches "don't". */
function norm(p: HumanPrompt): string {
  return p.normalized.replace(/’/g, "'");
}

function wordCount(p: HumanPrompt): number {
  const t = p.text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function classifyPrompt(p: HumanPrompt): SightingType | null {
  const n = norm(p);
  for (const [type, test] of RULES) if (test(p, n)) return type;
  return null;
}

export interface Candidate {
  type: SightingType;
  /** the prompt that is quoted, timed and hashed */
  prompt: HumanPrompt;
  metric?: string;
  score: number;
  /** trained-human: every trained reply of the session, for `Sighting.quotes` only */
  also?: readonly HumanPrompt[];
}

/** 32-bit FNV-1a */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function scoreCandidate(type: SightingType, p: HumanPrompt): number {
  const words = wordCount(p);
  const hour = p.timestamp.getHours();
  return (
    SIGHTING_SPECS[type].base +
    (words <= 12 ? 2 : 0) +
    (words <= 5 ? 1 : 0) +
    Math.min(temperScore(p.text).score, 3) +
    (p.turn.toolCalls >= MANAGEMENT_TOOL_CALLS ? 2 : 0) +
    (hour < 5 ? 1 : 0)
  );
}

function fmtInt(n: number): string {
  return n.toLocaleString('en-US');
}

/** trained-human first (one candidate per qualifying session), then the first matching row. */
export function findCandidates(eligible: readonly HumanPrompt[]): Candidate[] {
  const out: Candidate[] = [];
  const trained = new Set<string>();
  const bySession = new Map<string, HumanPrompt[]>();
  for (const p of eligible) {
    if (p.source !== 'typed' || !TRAINED_RE.test(norm(p))) continue;
    let arr = bySession.get(p.sessionId);
    if (!arr) bySession.set(p.sessionId, (arr = []));
    arr.push(p);
  }
  for (const arr of [...bySession.values()]) {
    if (arr.length < TRAINED_MIN) continue;
    for (const p of arr) trained.add(p.uuid);
    // commonest phrase; ties go to the phrase heard first
    const counts = new Map<string, HumanPrompt[]>();
    for (const p of arr) {
      const k = norm(p);
      const list = counts.get(k);
      if (list) list.push(p);
      else counts.set(k, [p]);
    }
    let best: HumanPrompt[] = [];
    for (const list of counts.values()) if (list.length > best.length) best = list;
    const quoted = best[0];
    out.push({ type: 'trained-human', prompt: quoted, metric: `×${fmtInt(arr.length)} in one session`, score: scoreCandidate('trained-human', quoted), also: arr });
  }
  for (const p of eligible) {
    if (trained.has(p.uuid)) continue;
    const type = classifyPrompt(p);
    if (!type) continue;
    const metric = type === 'minimum-viable-management' ? `${fmtInt(p.turn.toolCalls)} tool calls` : undefined;
    out.push({ type, prompt: p, metric, score: scoreCandidate(type, p) });
  }
  return out;
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    b.score - a.score ||
    wordCount(a.prompt) - wordCount(b.prompt) ||
    a.prompt.timestamp.getTime() - b.prompt.timestamp.getTime() ||
    (a.prompt.uuid < b.prompt.uuid ? -1 : a.prompt.uuid > b.prompt.uuid ? 1 : 0)
  );
}

/** Greedy: one per type, one per session, nothing too similar to an earlier pick. Stops at 5. */
export function pickCandidates(candidates: readonly Candidate[]): Candidate[] {
  const sorted = [...candidates].sort(compareCandidates);
  const picks: Candidate[] = [];
  const types = new Set<SightingType>();
  const sessions = new Set<string>();
  for (const c of sorted) {
    if (picks.length >= MAX_SIGHTINGS) break;
    if (types.has(c.type) || sessions.has(c.prompt.sessionId)) continue;
    const n = norm(c.prompt);
    if (picks.some((p) => similarity(norm(p.prompt), n) >= SIMILARITY_LIMIT)) continue;
    picks.push(c);
    types.add(c.type);
    sessions.add(c.prompt.sessionId);
  }
  return picks;
}

export const MAX_QUOTES = 8;

/** The quoted form of a prompt: whitespace collapsed, profanity masked. The gate already rejected anything redactSecrets would change. */
export function quoteText(p: HumanPrompt): string {
  return maskProfanity(p.text.replace(/\s+/g, ' ').trim());
}

/**
 * Every quotable prompt of the sighting's type, best first: the sighting's own quote (and, for
 * trained-human, the session's other trained replies), then the other candidates of that type by
 * score, de-duplicated (case-insensitively), at most 8. Each entry keeps the prompt it came from.
 * `candidates` must come from gated prompts, so every entry passed the same gate as the quote.
 */
export function quoteEntries(c: Candidate, candidates: readonly Candidate[]): { text: string; prompt: HumanPrompt }[] {
  const out: { text: string; prompt: HumanPrompt }[] = [];
  const seen = new Set<string>();
  const add = (p: HumanPrompt) => {
    const q = quoteText(p);
    const k = q.toLowerCase();
    if (!q || seen.has(k) || out.length >= MAX_QUOTES) return;
    seen.add(k);
    out.push({ text: q, prompt: p });
  };
  add(c.prompt);
  for (const p of c.also ?? []) add(p);
  for (const o of [...candidates].filter((x) => x.type === c.type).sort(compareCandidates)) {
    add(o.prompt);
    for (const p of o.also ?? []) add(p);
  }
  return out;
}

/** The text of `quoteEntries`. */
export function quoteList(c: Candidate, candidates: readonly Candidate[]): string[] {
  return quoteEntries(c, candidates).map((e) => e.text);
}

/**
 * Minimum-viable-management totals over every prompt of that type, gated or not: counts only,
 * no text, so safe under --no-quotes. `all` is every prompt of the run (before the gate).
 * Undefined when there are none.
 */
export function managementTally(all: readonly HumanPrompt[]): SightingTally | undefined {
  const tally: SightingTally = { count: 0, words: 0, toolCalls: 0 };
  for (const c of findCandidates(all)) {
    if (c.type !== 'minimum-viable-management') continue;
    tally.count++;
    tally.words += wordCount(c.prompt);
    tally.toolCalls += c.prompt.turn.toolCalls;
  }
  return tally.count ? tally : undefined;
}

/**
 * `candidates`: every candidate of the run, for `quotes`; leave it out and `quotes` holds only the quote.
 * `tally`: from `managementTally`, set on a minimum-viable-management sighting only.
 */
export function toSighting(c: Candidate, quotes: boolean, candidates: readonly Candidate[] = [c], tally?: SightingTally): Sighting {
  const spec = SIGHTING_SPECS[c.type];
  const caption = spec.captions[fnv1a(c.prompt.uuid) % spec.captions.length];
  const s: Sighting = { type: c.type, title: spec.title, caption, at: c.prompt.timestamp.toISOString() };
  if (quotes) {
    s.quote = quoteText(c.prompt);
    const entries = quoteEntries(c, candidates);
    s.quotes = entries.map((e) => e.text);
    if (c.type === 'minimum-viable-management') s.quoteToolCalls = entries.map((e) => e.prompt.turn.toolCalls);
  }
  if (tally && c.type === 'minimum-viable-management') s.tally = { ...tally };
  let metric = c.metric;
  if (!quotes && !metric) {
    const n = wordCount(c.prompt);
    metric = `${fmtInt(n)} ${n === 1 ? 'word' : 'words'}, withheld`;
  }
  if (metric) s.metric = metric;
  return s;
}

/**
 * 3-5 sightings, best first, or undefined. `eligible` must already have passed the gate;
 * `all` is every prompt before the gate, for the management tally (counts only).
 */
export function selectSightings(eligible: readonly HumanPrompt[], quotes: boolean, all: readonly HumanPrompt[] = eligible): Sighting[] | undefined {
  const candidates = findCandidates(eligible);
  const picks = pickCandidates(candidates);
  if (picks.length < MIN_SIGHTINGS) return undefined;
  const tally = managementTally(all);
  return picks.map((c) => toSighting(c, quotes, candidates, tally));
}
