process.env.TZ = 'UTC';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'path';
import type { SightingType } from '../analytics/models';
import type { Logger } from '../util/logger';
import { buildGateContext, capitalizedMidSentence, directoryWords, gateFailures, gateReason, type GateContext } from './gate';
import { buildTestimony, loadTestimony } from './index';
import type { ClaudeSession, HumanPrompt } from './models';
import {
  classifyPrompt,
  findCandidates,
  fnv1a,
  managementTally,
  MANAGEMENT_TOOL_CALLS,
  MAX_QUOTES,
  pickCandidates,
  quoteText,
  scoreCandidate,
  selectSightings,
  SIGHTING_SPECS,
  toSighting,
} from './sightings';
import { normalizePrompt } from './text';

const FIXTURES = path.join(__dirname, '__fixtures__');
const logger: Logger = { log: () => {}, warn: () => {}, error: () => {}, verbose: () => {} };
const NO_NOUNS: GateContext = { properNouns: new Set() };

let seq = 0;
function prompt(text: string, o: Partial<HumanPrompt> & { toolCalls?: number } = {}): HumanPrompt {
  seq++;
  const { toolCalls, ...rest } = o;
  return {
    uuid: `p-${String(seq).padStart(4, '0')}`,
    sessionId: `s-${seq}`,
    project: 'proj',
    timestamp: new Date(Date.UTC(2026, 2, 1, 12, 0, seq)),
    text,
    normalized: normalizePrompt(text),
    words: text.trim().split(/\s+/).length,
    chars: text.length,
    hasImage: false,
    hasPaste: false,
    source: 'typed',
    turn: { outputTokens: 0, toolCalls: toolCalls ?? 0 },
    ...rest,
  };
}

function session(projectDir: string, cwd: string | undefined, prompts: HumanPrompt[]): ClaudeSession {
  const t = new Date('2026-03-01T00:00:00Z');
  return {
    sessionId: 'x',
    projectKey: cwd ?? projectDir,
    project: 'x',
    cwd,
    start: t,
    end: t,
    activeMinutes: 0,
    messages: [{ uuid: 'm', sessionId: 'x', kind: 'human_prompt', timestamp: t, projectDir, cwd, isSidechain: false, fromSubagentFile: false, file: 'f' }],
    prompts,
    interrupts: 0,
    endedOnInterrupt: false,
  };
}

// ------------------------------------------------------------------ gate

test('gate: a plain short prompt is eligible', () => {
  assert.equal(gateReason(prompt('stop deleting the tests'), NO_NOUNS), null);
});

test('gate rule 1 (shape): kind, image, paste, lines, words, chars', () => {
  assert.equal(gateReason(prompt('stop deleting the tests', { source: 'rejection_feedback' }), NO_NOUNS), 'shape');
  assert.equal(gateReason(prompt('what is this', { hasImage: true }), NO_NOUNS), 'shape');
  assert.equal(gateReason(prompt('is it merged', { hasPaste: true }), NO_NOUNS), 'shape');
  assert.equal(gateReason(prompt('stop that\nnow'), NO_NOUNS), 'shape');
  assert.equal(gateReason(prompt(Array(23).fill('go').join(' ')), NO_NOUNS), 'shape');
  assert.equal(gateReason(prompt(Array(22).fill('go').join(' ')), NO_NOUNS), null);
  assert.equal(gateReason(prompt(`${'please '.repeat(17)}stop`), NO_NOUNS), 'shape'); // 18 words, > 120 chars
  assert.equal(gateReason(prompt('   '), NO_NOUNS), 'shape');
});

test('gate rule 2 (chars): URL, slash, @, #, backtick, quote, brackets, 3+ digits', () => {
  for (const t of [
    'stop opening example.com', 'read the docs/file', 'read the docs\\file', 'ask @team', 'see issue #4',
    'run `make`', 'he said "no"', 'use <div>', 'use a > b', 'try port 300', 'open https:x',
  ]) {
    assert.equal(gateReason(prompt(t), NO_NOUNS), 'chars', t);
  }
  assert.equal(gateReason(prompt('try step 12'), NO_NOUNS), null);
});

test('gate rule 3 (secret): anything redactSecrets would change', () => {
  assert.equal(gateReason(prompt('never commit AKIAABCDEFGHIJKLMNOP again'), NO_NOUNS), 'secret');
});

test('gate rule 4 (unknown word): names and jargon outside the vocabularies', () => {
  assert.equal(gateReason(prompt('ask priya if it is merged'), NO_NOUNS), 'unknown-word');
  // known: common, dev, extra, profanity (inflected too), typos, allow list, short words
  assert.equal(gateReason(prompt("don't refactor the fucking cache, teh build is ok xy"), NO_NOUNS), null);
  // possessive 's is stripped before lookup
  assert.equal(gateReason(prompt("the server's cache"), NO_NOUNS), null);
});

test('gate rule 5 (proper noun): capitalized mid-sentence anywhere, or a project directory word', () => {
  const ctx = buildGateContext([
    session('-tmp-prisma-portal', '/tmp/prisma-portal', [prompt('ask Redis about it'), prompt('Stop. Supabase is fine')]),
  ]);
  assert.ok(ctx.properNouns.has('prisma'));
  assert.ok(ctx.properNouns.has('redis'));
  assert.ok(!ctx.properNouns.has('stop'), 'sentence start is not a proper noun');
  assert.ok(!ctx.properNouns.has('supabase'), 'after a full stop is a sentence start');
  assert.ok(!ctx.properNouns.has('portal'), 'common words never count');
  assert.equal(gateReason(prompt('never touch prisma again'), ctx), 'proper-noun');
  assert.equal(gateReason(prompt('never touch redis again'), ctx), 'proper-noun');
  assert.equal(gateReason(prompt('never touch supabase again'), ctx), null);
});

test('gate rule 5 helpers', () => {
  assert.deepEqual(capitalizedMidSentence('Ask Dana. Then Kim! ok so Lee: Max\nRay'), ['dana', 'kim', 'lee']);
  assert.deepEqual(directoryWords('-Users-me-acmeCorp_portal.v2'), ['users', 'me', 'acme', 'corp', 'portal', 'v']);
});

test('gate rule 6 (pronoun): third persons are not discussed', () => {
  for (const t of ['did she push it', 'ask him', 'is it his', "he's done", 'her branch', 'it is hers']) {
    assert.ok(gateFailures(prompt(t), NO_NOUNS).includes('pronoun'), t);
  }
  assert.equal(gateReason(prompt('did she push it'), NO_NOUNS), 'pronoun');
  assert.equal(gateReason(prompt('the hero shell helper'), NO_NOUNS), null);
});

test('gate rule 7 (sensitive): money, health, legal, jobs, credentials, clients', () => {
  for (const t of [
    'never ask about my salary', 'the doctor called', 'reset the passwords', 'the clients hate it', 'we are hiring',
    'add the account', 'a lawsuit', 'my therapist', 'the invoices', 'new login', 'rotate tokens', 'any customers',
  ]) {
    assert.ok(gateFailures(prompt(t), NO_NOUNS).includes('sensitive'), t);
  }
  assert.equal(gateReason(prompt('the doctor called'), NO_NOUNS), 'sensitive');
  assert.deepEqual(gateFailures(prompt('stop deleting the tests'), NO_NOUNS), []);
});

// ----------------------------------------------------------------- types

test('each type is recognized', () => {
  const cases: [string, SightingType, Partial<HumanPrompt> & { toolCalls?: number }][] = [
    ['that is not what I asked for', 'territorial-display', {}],
    ['like i said, use the cache', 'territorial-display', {}],
    ['stop deleting the tests', 'restraining-order', {}],
    ['never use tabs', 'restraining-order', {}],
    ["don't ever do that", 'restraining-order', {}],
    ['thanks for nothing', 'passive-aggression', {}],
    ['oh great, it broke again', 'passive-aggression', {}],
    ['yes to everything', 'full-surrender', {}],
    ['go with your recommendations', 'full-surrender', {}],
    ['you decide', 'full-surrender', {}],
    ['is it pushed?', 'separation-call', {}],
    ['did you merge, is it all merged?', 'separation-call', {}],
    ['my bad, wrong branch', 'rare-admission', {}],
    ['i missed that', 'rare-admission', {}],
    ['hello', 'first-contact', {}],
    ['thank you', 'first-contact', {}],
    ['ship it now', 'minimum-viable-management', { toolCalls: 20 }],
    ['refactor', 'grunt', {}],
  ];
  for (const [text, type, o] of cases) assert.equal(classifyPrompt(prompt(text, o)), type, text);
});

test('types: thresholds and exclusions', () => {
  assert.equal(classifyPrompt(prompt('is it pushed')), null, 'separation-call needs a question mark');
  assert.equal(classifyPrompt(prompt('so is the thing we talked about earlier today pushed?')), null, 'separation-call is at most 9 words');
  assert.equal(classifyPrompt(prompt('ship it now', { toolCalls: 19 })), null);
  assert.equal(classifyPrompt(prompt('ship it now please ok', { toolCalls: 99 })), null, 'management is at most 4 words');
  assert.equal(classifyPrompt(prompt('yes')), null, 'ACK is not a grunt');
  assert.equal(classifyPrompt(prompt('continue')), null, 'VAGUE is not a grunt');
  assert.equal(classifyPrompt(prompt('done')), null, 'trained-human phrases are not grunts');
  assert.equal(classifyPrompt(prompt('hello there friend')), null, 'first contact is at most 2 words');
  // first matching row wins: territorial-display before restraining-order
  assert.equal(classifyPrompt(prompt('stop changing it, not what i asked')), 'territorial-display');
});

test('trained-human: 4+ in one session, commonest quote, metric, removed from other types', () => {
  const sid = 'trained';
  const ps = ['done', 'signed in', 'done', 'done'].map((t) => prompt(t, { sessionId: sid }));
  const c = findCandidates(ps);
  assert.equal(c.length, 1);
  assert.equal(c[0].type, 'trained-human');
  assert.equal(c[0].prompt.text, 'done');
  assert.equal(c[0].metric, '×4 in one session');
  // three is not enough, and spread over sessions does not count
  assert.equal(findCandidates(['done', 'done', 'done'].map((t) => prompt(t, { sessionId: 'three' }))).length, 0);
  assert.equal(findCandidates(['done', 'done', 'done', 'done'].map((t) => prompt(t))).length, 0);
});

test('minimum-viable-management carries the tool-call metric', () => {
  const [c] = findCandidates([prompt('ship', { toolCalls: 61 })]);
  assert.equal(c.type, 'minimum-viable-management');
  assert.equal(c.metric, '61 tool calls');
});

test('minimum-viable-management: the threshold is 20 tool calls', () => {
  assert.equal(MANAGEMENT_TOOL_CALLS, 20);
  assert.equal(classifyPrompt(prompt('ship', { toolCalls: 20 })), 'minimum-viable-management');
  assert.equal(classifyPrompt(prompt('ship', { toolCalls: 19 })), 'grunt');
});

test('minimum-viable-management: quoteToolCalls is aligned with quotes', () => {
  const ps = [prompt('ship it', { toolCalls: 63 }), prompt('fix the build', { toolCalls: 21 }), prompt('make it work', { toolCalls: 30 }), prompt('Ship it', { toolCalls: 99 })];
  const candidates = findCandidates(ps);
  const c = pickCandidates(candidates).find((x) => x.type === 'minimum-viable-management')!;
  const s = toSighting(c, true, candidates);
  assert.equal(s.quoteToolCalls!.length, s.quotes!.length);
  const byText = new Map(ps.map((p) => [quoteText(p).toLowerCase(), p.turn.toolCalls]));
  for (let i = 0; i < s.quotes!.length; i++) {
    const want = ps.find((p) => quoteText(p) === s.quotes![i])!.turn.toolCalls;
    assert.equal(s.quoteToolCalls![i], want, s.quotes![i]);
    assert.ok(byText.has(s.quotes![i].toLowerCase()));
  }
  // other types never carry it
  const g = toSighting(findCandidates([prompt('hello')])[0], true);
  assert.equal('quoteToolCalls' in g, false);
});

test('minimum-viable-management: the tally sums every prompt of the type, gated or not', () => {
  const quotable = [prompt('ship it', { toolCalls: 63 }), prompt('fix the build', { toolCalls: 21 })];
  const gatedOut = prompt('fix globex', { toolCalls: 40 }); // fails the gate (unknown word)
  assert.notEqual(gateReason(gatedOut, NO_NOUNS), null);
  const others = [prompt('hello', { toolCalls: 90 }), prompt('ship it now please ok', { toolCalls: 99 }), prompt('ship', { toolCalls: 19 })];
  const all = [...quotable, gatedOut, ...others];
  assert.deepEqual(managementTally(all), { count: 3, words: 2 + 3 + 2, toolCalls: 63 + 21 + 40 });
  assert.equal(managementTally(others), undefined);

  const eligible = [...quotable, prompt('stop deleting the tests'), prompt('is it pushed?')];
  const s = selectSightings(eligible, true, all)!;
  const m = s.find((x) => x.type === 'minimum-viable-management')!;
  assert.deepEqual(m.tally, { count: 3, words: 7, toolCalls: 124 });
  assert.ok(!m.quotes!.includes(quoteText(gatedOut)), 'gated-out prompts count but are never quoted');
  assert.equal(m.quotes!.length, 2);
  for (const x of s) if (x.type !== 'minimum-viable-management') assert.equal('tally' in x, false);
});

test('minimum-viable-management under --no-quotes: tally stays, quoteToolCalls goes', () => {
  const all = [prompt('ship it', { toolCalls: 63 }), prompt('stop deleting the tests'), prompt('is it pushed?')];
  const m = selectSightings(all, false)!.find((x) => x.type === 'minimum-viable-management')!;
  assert.deepEqual(m.tally, { count: 1, words: 2, toolCalls: 63 });
  assert.equal('quotes' in m, false);
  assert.equal('quoteToolCalls' in m, false);
});

// --------------------------------------------------------------- picking

test('score: base + brevity + temper + tool calls + small hours', () => {
  const p = prompt('stop deleting the tests'); // 4 words, noon
  assert.equal(scoreCandidate('restraining-order', p), 8 + 2 + 1 + 1 /* "^stop" phrase */);
  const night = prompt('you decide', { timestamp: new Date('2026-03-01T03:00:00Z'), toolCalls: 20 });
  assert.equal(scoreCandidate('full-surrender', night), 6 + 2 + 1 + 2 + 1);
  const long = prompt('you decide what to do with the old cache layer and the new one please');
  assert.equal(scoreCandidate('full-surrender', long), 6);
});

test('picking: best first, one per type, one per session, no near-duplicates, at most 5', () => {
  const ps = [
    prompt('that is not what I asked for'),
    prompt('that is not what I asked for!'), // same type: type cap
    prompt('refactor', { toolCalls: 80 }), // management, scores high
    prompt('refactor'), // a grunt, but identical text to an earlier pick: similarity cap
    prompt('stop deleting the tests', { sessionId: 'shared' }),
    prompt('you decide', { sessionId: 'shared' }), // session cap
    prompt('oh great, it broke again'),
    prompt('is it pushed?'),
    prompt('my bad, wrong branch'),
    prompt('hello'),
    prompt('refactor'),
  ];
  const picks = pickCandidates(findCandidates(ps));
  assert.equal(picks.length, 5);
  const types = picks.map((p) => p.type);
  assert.equal(new Set(types).size, 5);
  assert.equal(new Set(picks.map((p) => p.prompt.sessionId)).size, 5);
  assert.ok(types.includes('territorial-display'));
  assert.ok(types.includes('minimum-viable-management'));
  assert.ok(!types.includes('grunt'), 'near-duplicate of an earlier pick');
  assert.equal(picks.find((p) => p.type === 'territorial-display')!.prompt.text, 'that is not what I asked for');
  for (let i = 1; i < picks.length; i++) assert.ok(picks[i - 1].score >= picks[i].score);
  assert.ok(!types.includes('full-surrender'), 'the restraining order took the shared session');
});

test('picking: ties break on fewer words, then earlier time, then uuid', () => {
  const a = prompt('hello', { timestamp: new Date('2026-03-02T12:00:00Z'), uuid: 'b' });
  const b = prompt('hello', { timestamp: new Date('2026-03-01T12:00:00Z'), uuid: 'c' });
  const c = prompt('hello', { timestamp: new Date('2026-03-01T12:00:00Z'), uuid: 'a' });
  const [first] = pickCandidates(findCandidates([a, b, c]));
  assert.equal(first.prompt.uuid, 'a');
  const short = prompt('i missed it');
  const longer = prompt('i missed it again today');
  // same type and score band: fewer words first
  const order = pickCandidates(findCandidates([longer, short]));
  assert.equal(order[0].prompt, short);
});

test('picking is deterministic regardless of input order', () => {
  const ps = [
    prompt('that is not what I asked for'), prompt('stop deleting the tests'), prompt('oh great, it broke again'),
    prompt('is it pushed?'), prompt('my bad, wrong branch'), prompt('hello'), prompt('refactor'), prompt('you decide'),
  ];
  const a = selectSightings(ps, true);
  const b = selectSightings([...ps].reverse(), true);
  const c = selectSightings([ps[3], ps[0], ps[6], ps[1], ps[7], ps[2], ps[5], ps[4]], true);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
});

test('fewer than 3 picks gives undefined', () => {
  assert.equal(selectSightings([prompt('hello'), prompt('refactor')], true), undefined);
  assert.equal(selectSightings([prompt('hello'), prompt('hello'), prompt('hi')], true), undefined, 'one type, one pick');
  assert.ok(selectSightings([prompt('hello'), prompt('refactor'), prompt('you decide')], true));
});

test('sighting fields: title, caption by fnv1a(uuid), masked quote, ISO time', () => {
  const p = prompt('stop deleting the damn tests', { uuid: 'fixed-uuid' });
  const [s] = selectSightings([p, prompt('hello'), prompt('refactor')], true)!;
  assert.equal(s.type, 'restraining-order');
  assert.equal(s.title, 'House Rules');
  const caps = SIGHTING_SPECS['restraining-order'].captions;
  assert.equal(s.caption, caps[fnv1a('fixed-uuid') % caps.length]);
  assert.equal(s.quote, 'stop deleting the d**n tests');
  assert.equal(s.at, p.timestamp.toISOString());
  assert.deepEqual(s.quotes, ['stop deleting the d**n tests']);
  assert.deepEqual(Object.keys(s).sort(), ['at', 'caption', 'quote', 'quotes', 'title', 'type']);
});

// ---------------------------------------------------------------- quotes

test('quotes: trained-human lists the session\'s other trained replies after the quote', () => {
  const sid = { sessionId: 'trained' };
  const ps = ['done', 'signed in', 'done', 'Done', 'updated', 'done'].map((t) => prompt(t, sid));
  const s = selectSightings([...ps, prompt('hello'), prompt('you decide')], true)!.find((x) => x.type === 'trained-human')!;
  assert.equal(s.quote, 'done');
  assert.deepEqual(s.quotes, ['done', 'signed in', 'updated']);
  assert.equal(s.caption, 'Good boy.');
});

function built(prompts: HumanPrompt[]) {
  return { sessions: [session('-Users-me-proj', '/Users/me/proj', prompts)], prompts, duplicateRows: 0 };
}

test('quotes: gated like the quote; an unsafe prompt of the same type never appears', () => {
  const ps = [
    prompt('never push to main'),
    prompt('never ask about my salary'), // restraining-order, but sensitive
    prompt('never touch the Kubernetes config'), // capitalized mid-sentence: proper noun
    prompt('never paste AKIAABCDEFGHIJKLMNOP again'), // secret
    prompt('stop changing the tests'),
    prompt('hello'),
    prompt('you decide'),
  ];
  const t = buildTestimony(built(ps), true).testimony!;
  const s = t.sightings.find((x) => x.type === 'restraining-order')!;
  assert.equal(s.quotes![0], s.quote);
  assert.deepEqual([...s.quotes!].sort(), ['never push to main', 'stop changing the tests']);
  const json = JSON.stringify(t);
  for (const w of ['salary', 'Kubernetes', 'AKIA']) assert.ok(!json.includes(w), w);
});

test('quotes: own quote first, then best first, de-duplicated, masked, at most 8', () => {
  const own = prompt('stop deleting the damn tests', { sessionId: 'own' });
  const others = [
    prompt('stop deleting things'), // fewest words: the best of the rest
    prompt('Stop deleting things'), // same as above ignoring case
    prompt('stop   deleting things'), // same once whitespace is collapsed
    ...['never', 'stop adding', 'stop changing', 'stop moving', 'stop guessing', 'stop asking', 'stop pushing', 'never edit', 'never move']
      .map((w) => prompt(`${w} the files`)),
  ];
  const candidates = findCandidates([own, ...others]);
  const c = candidates.find((x) => x.prompt === own)!;
  const s = toSighting(c, true, candidates);
  assert.equal(s.quotes!.length, MAX_QUOTES);
  assert.equal(s.quotes![0], 'stop deleting the d**n tests');
  assert.equal(s.quotes![0], s.quote);
  assert.equal(s.quotes![1], 'stop deleting things');
  assert.equal(new Set(s.quotes!.map((q) => q.toLowerCase())).size, s.quotes!.length);
  const rest = candidates.filter((x) => x.type === c.type && x.prompt !== own).sort((a, b) => b.score - a.score);
  // the remaining slots follow the candidate order (score, then fewer words, then time)
  const scores = s.quotes!.slice(1).map((q) => rest.find((x) => quoteText(x.prompt) === q)!.score);
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i - 1] >= scores[i]);
  // other types never join
  assert.ok(!toSighting(c, true, findCandidates([own, prompt('hello')])).quotes!.includes('hello'));
});

test('fnv1a is the 32-bit FNV-1a', () => {
  assert.equal(fnv1a(''), 0x811c9dc5);
  assert.equal(fnv1a('a'), 0xe40c292c);
});

test('--no-quotes: no quote, word count metric when there is no other metric', () => {
  const s = selectSightings(
    [prompt('stop deleting the tests'), prompt('hello'), prompt('ship', { toolCalls: 50 })],
    false,
  )!;
  for (const x of s) {
    assert.equal('quote' in x, false);
    assert.equal('quotes' in x, false);
  }
  const byType = Object.fromEntries(s.map((x) => [x.type, x]));
  assert.equal(byType['restraining-order'].metric, '4 words, withheld');
  assert.equal(byType['first-contact'].metric, '1 word, withheld');
  assert.equal(byType['minimum-viable-management'].metric, '50 tool calls');
});

// --------------------------------------------------------------- fixture

const PROJECT_NAMES = ['alpha', 'beta', 'gamma', 'delta', 'globex', 'portal', 'tmp'];
const TRAPS = ['priya', 'Prisma', 'prisma', 'AKIA', 'salary', 'SENTINEL', 'she', 'example', 'dump'];

test('fixture: 3-5 sightings, none of the planted traps, no internal keys', async () => {
  const t = (await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: true, logger }))!;
  assert.ok(t);
  assert.ok(t.sightings.length >= 3 && t.sightings.length <= 5);
  assert.equal(new Set(t.sightings.map((s) => s.type)).size, t.sightings.length);
  const json = JSON.stringify(t);
  for (const k of ['"uuid"', '"sessionId"', '"project"', '"cwd"', '"file"']) assert.ok(!json.includes(k), k);
  const strings = JSON.stringify(t.sightings);
  for (const w of [...PROJECT_NAMES, ...TRAPS]) assert.ok(!new RegExp(`\\b${w}`, 'i').test(strings), w);
  assert.ok(t.observed.from <= t.observed.to);
  assert.equal(t.observed.from, '2024-03-01T12:00:00.000Z'); // earliest fixture row (gamma)
  assert.equal(t.observed.to, '2026-09-01T10:07:00.000Z');
});

test('fixture: at least 7 eligible candidates, and every trap is rejected', async () => {
  const { readTranscripts, buildTestimony } = await import('./index');
  const built = (await readTranscripts({ claudeDir: FIXTURES, range: {}, logger }))!;
  const { diagnostics, testimony } = buildTestimony(built, true);
  assert.ok(diagnostics.candidates >= 7, `candidates ${diagnostics.candidates}`);
  const ctx = buildGateContext(built.sessions);
  // every listed quote is the masked form of a prompt that passed the gate
  const gated = new Set(built.prompts.filter((p) => gateReason(p, ctx) === null).map(quoteText));
  for (const s of testimony!.sightings) for (const q of s.quotes!) assert.ok(gated.has(q), q);
  const reasons = new Map(built.prompts.map((p) => [p.text, gateReason(p, ctx)]));
  assert.equal(reasons.get('ask priya if it is merged?'), 'unknown-word');
  assert.equal(reasons.get('is the globex build merged?'), 'unknown-word');
  assert.equal(reasons.get('stop changing the Globex config'), 'unknown-word');
  assert.equal(reasons.get('never touch prisma again'), 'proper-noun');
  assert.equal(reasons.get('never commit AKIAABCDEFGHIJKLMNOP again'), 'secret');
  assert.equal(reasons.get('did she push it?'), 'pronoun');
  const salary = built.prompts.find((p) => p.text === 'never ask about my salary')!;
  assert.ok(gateFailures(salary, ctx).includes('sensitive'));
  assert.equal(reasons.get('is it merged?'), 'shape', 'the paste row');
  // side-agent and peer notes, and the accepted suggestion, never became prompts
  const texts = built.prompts.map((p) => p.text);
  assert.ok(!texts.some((t) => t.includes('SENTINEL')));
  assert.equal(texts.filter((t) => t === 'yes to everything').length, 0);
});

test('fixture: deterministic, and --no-quotes leaves no quote key', async () => {
  const a = await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: true, logger });
  const b = await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: true, logger });
  assert.deepEqual(a, b);
  const n = await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: false, logger });
  assert.ok(n);
  assert.ok(!JSON.stringify(n).includes('"quote"'));
  assert.ok(!JSON.stringify(n).includes('"quotes"'));
  for (const s of a!.sightings) assert.equal(s.quotes?.[0], s.quote);
  assert.deepEqual(n!.sightings.map((s) => s.type), a!.sightings.map((s) => s.type));
});

test('fixture: a 2026 range still finds testimony', async () => {
  const range = { since: new Date('2026-01-01T00:00:00Z'), until: new Date('2026-12-31T23:59:59Z') };
  const t = await loadTestimony({ claudeDir: FIXTURES, range, quotes: true, logger });
  assert.ok(t && t.sightings.length >= 3);
  assert.ok(t.observed.from >= '2026-01-01');
});
