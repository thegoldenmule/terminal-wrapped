import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'path';
import { TYPOS } from '../analytics/text/typos';
import type { Logger } from '../util/logger';
import { EVERYDAY_WORDS } from './data/englishWords';
import type { GateContext } from './gate';
import { buildTestimony, loadTestimony, MIN_MISSPELLINGS_ALONE } from './index';
import { correct, findMisspellings, MAX_MISSPELLINGS, tokenize } from './misspellings';
import type { ClaudeSession, HumanPrompt } from './models';

const FIXTURES = path.join(__dirname, '__fixtures__');
const logger: Logger = { log: () => {}, warn: () => {}, error: () => {}, verbose: () => {} };
const NO_NOUNS: GateContext = { properNouns: new Set() };

let seq = 0;
function prompt(text: string, o: Partial<HumanPrompt> = {}): HumanPrompt {
  seq++;
  return {
    uuid: `m-${seq}`, sessionId: `s-${seq}`, project: 'proj', timestamp: new Date(Date.UTC(2026, 2, 1, 12, 0, seq)),
    text, normalized: text.toLowerCase(), words: text.split(/\s+/).length, chars: text.length,
    hasImage: false, hasPaste: false, source: 'typed', turn: { outputTokens: 0, toolCalls: 0 }, ...o,
  };
}
const words = (text: string, ctx = NO_NOUNS) => findMisspellings([prompt(text)], ctx).map((m) => m.word);

test('correct: a single slip from exactly one everyday word', () => {
  const cases: Record<string, string> = {
    confusingg: 'confusing', // doubled letter
    somwhere: 'somewhere', // dropped letter
    mentoin: 'mention', // two swapped
    buttpn: 'button', // the next key along
    apparant: 'apparent', // sounds the same
    seperate: 'separate', // the hand-made list
    teh: 'the',
  };
  for (const [w, fix] of Object.entries(cases)) assert.equal(correct(w), fix, w);
});

test('correct: says nothing when it could be two words', () => {
  for (const w of ['achive', 'usre', 'plase', 'formt']) assert.equal(correct(w), undefined, w);
});

test('correct: names, jargon, products, slang, British spellings, contractions and coinages are not misspellings', () => {
  const fine = `
    colour organise optimised initialiser behaviour catalogue modelling judgement centre licence whilst learnt
    dont doesnt wouldnt couldnt shouldnt arent werent youre theyre thats
    gonna wanna kinda dunno lemme thanx gotta anyways yall
    config repo repos json yaml regex async const param params webhook kubectl subagents worktree
    flickr tumblr figma canva spotify valkey vimeo vercel supabase jupyter pydantic revolut quora
    mavrin kaylee vishal niamh sergei jorge bjorne raman
    rebase rebased inlining serde voxel varint shader sharded embedder initializers profilers
    redeployable unmerged subfolder commonjs openid runnin checkins sooo pleaseee
    archivo consola projekt
  `.split(/\s+/).filter(Boolean);
  for (const w of fine) assert.equal(correct(w), undefined, w);
});

test('correct: every fix is an everyday dictionary word or a plain contraction', () => {
  for (const w of Object.keys(TYPOS)) {
    const fix = correct(w);
    if (fix) assert.ok(EVERYDAY_WORDS.has(fix) || fix.length < 4 || /^[a-z]+n't$/.test(fix), `${w}: ${fix}`);
  }
  assert.equal(correct('javscript'), undefined, 'not a dictionary word');
});

test('tokenize: code, paths, URLs, flags, slugs, quoted text and block quotes are not prose', () => {
  const t = 'fix `recieve` in src/adress/x.ts at https://a.io/libary, --verison foo-definately user_adress getAdress() "occured"\n> beleive\nwell, thsi one';
  assert.deepEqual(tokenize({ text: t, chars: t.length }).prose, ['fix', 'in', 'at', 'well', 'thsi', 'one']);
  assert.deepEqual(words(t), ['thsi']);
});

test('tokenize: a prompt cut at the length limit loses its last, half-finished word', () => {
  assert.deepEqual(tokenize({ text: 'please check the enviro', chars: 5000 }).prose, ['please', 'check', 'the']);
});

test('counts every occurrence once, most frequent first, then alphabetically, at most 60', () => {
  const ps = [prompt('seperate the seperate parts, wierd'), prompt('a seperate thing and definately'), prompt('Seperate them')];
  assert.deepEqual(findMisspellings(ps, NO_NOUNS), [
    { word: 'seperate', fix: 'separate', count: 4 },
    { word: 'definately', fix: 'definitely', count: 1 },
    { word: 'wierd', fix: 'weird', count: 1 },
  ]);
  const many = findMisspellings([prompt(Object.keys(TYPOS).join(' '))], NO_NOUNS);
  assert.equal(many.length, MAX_MISSPELLINGS);
});

test('a word also used as a name, a project or in code is left out', () => {
  assert.deepEqual(words('the somwhere app'), ['somwhere']);
  assert.deepEqual(words('the somwhere app', { properNouns: new Set(['somwhere']) }), []);
  assert.deepEqual(words('Somwhere is down. restart somwhere'), []);
  assert.deepEqual(words('open somwhere/index.html and restart somwhere'), []);
  assert.deepEqual(words('`somwhere()` fails, is somwhere imported'), []);
});

test('words on a sensitive subject never appear', () => {
  assert.deepEqual(words('my salery and the pasword for the cleint'), []);
});

function built(prompts: HumanPrompt[]) {
  const t = new Date('2026-03-01T00:00:00Z');
  const s: ClaudeSession = {
    sessionId: 'x', projectKey: '/Users/me/proj', project: 'x', cwd: '/Users/me/proj', start: t, end: t, activeMinutes: 0,
    messages: [], prompts, interrupts: 0, endedOnInterrupt: false,
  };
  return { sessions: [s], prompts, duplicateRows: 0 };
}

test('without sightings, enough misspellings still make a testimony, and --no-quotes drops it', () => {
  const eight = 'seperate definately wierd beleive occured recieve untill thier';
  const b = built([prompt(eight)]);
  const { testimony } = buildTestimony(b, true);
  assert.deepEqual(testimony?.sightings, []);
  assert.equal(testimony?.misspellings?.length, MIN_MISSPELLINGS_ALONE);
  assert.equal(buildTestimony(b, false).testimony, undefined);
  assert.equal(buildTestimony(built([prompt('seperate definately')]), true).testimony, undefined);
});

test('fixture: only typed prose counts; pasted, quoted, coded, secret and client words stay out', async () => {
  const t = (await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: true, logger }))!;
  const found = Object.fromEntries(t.misspellings!.map((m) => [m.word, `${m.fix} ${m.count}`]));
  assert.equal(found.seperate, 'separate 2');
  assert.equal(found.confusingg, 'confusing 1');
  assert.ok(t.misspellings!.length >= 8);
  for (const m of t.misspellings!) assert.deepEqual(Object.keys(m), ['word', 'fix', 'count']);
  for (const w of ['globx', 'prizma', 'recieved', 'adress', 'occured', 'salery', 'enviroment', 'brokn', 'redacted']) assert.ok(!(w in found), w);
  const none = (await loadTestimony({ claudeDir: FIXTURES, range: {}, quotes: false, logger }))!;
  assert.ok(!('misspellings' in none));
});
