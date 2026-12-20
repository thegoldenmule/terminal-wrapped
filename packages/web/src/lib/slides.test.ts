import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SightingType, Stats } from '../api/types.ts';
import { applyDevOverrides } from './devOverrides.ts';
import { buildSlides, slideNumberOf } from './slides.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;
const none = new Set<SightingType>();
const kinds = (s: Stats, hidden: ReadonlySet<SightingType> = none) =>
  buildSlides({ github: s.github, testimony: s.testimony, hidden }).map((x) => x.kind);

test('full mock: the order of section 4', () => {
  const k = kinds(mock);
  const order = ['intro', 'opening', 'calendar', 'beat', 'claude-intro', 'sighting', 'offenses-intro', 'offense', 'offense-rest', 'score', 'persona', 'share'];
  const firsts = order.map((kind) => k.indexOf(kind as (typeof k)[number]));
  assert.ok(firsts.every((i) => i >= 0), 'every kind present');
  assert.deepEqual([...firsts].sort((a, b) => a - b), firsts);
  assert.equal(k.filter((x) => x === 'offense').length, 3);
  const fullBeats = mock.github!.story.acts.flatMap((a) => a.beats).filter((b) => b.kind === 'full').length;
  assert.equal(k.filter((x) => x === 'beat').length, fullBeats);
  assert.equal(k.at(-1), 'share');
});

test('keys are unique, neighbouring chapters differ in colour, one fling strip', () => {
  const slides = buildSlides({ github: mock.github, testimony: mock.testimony, hidden: none });
  assert.equal(new Set(slides.map((s) => s.key)).size, slides.length);
  for (let i = 1; i < slides.length; i++) {
    const [a, b] = [slides[i - 1], slides[i]];
    const sameChapter = a.kind === 'beat' && b.kind === 'beat' ? a.act.id === b.act.id : a.kind === 'sighting' || b.kind === 'sighting';
    if (!sameChapter) assert.notEqual(a.theme, b.theme, `${a.key} → ${b.key}`);
  }
  assert.equal(slides.filter((s) => s.kind === 'beat' && s.flings).length, 1);
});

test('hidden sightings drop out; the intro counts them', () => {
  const t = mock.testimony!.sightings.map((s) => s.type);
  const slides = buildSlides({ github: mock.github, testimony: mock.testimony, hidden: new Set([t[0], t[1]]) });
  assert.equal(slides.filter((s) => s.kind === 'sighting').length, t.length - 2);
  const intro = slides.find((s) => s.kind === 'claude-intro');
  assert.ok(intro && intro.kind === 'claude-intro' && intro.hiddenCount === 2);
});

test('states', () => {
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github')).slice(0, 3), ['intro', 'connect', 'claude-intro']);
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github,claude')), ['intro', 'connect']);
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=claude')).includes('claude-intro'));
  const clean = kinds(applyDevOverrides(mock, '?charges=0'));
  assert.ok(clean.includes('clean') && !clean.includes('offense') && !clean.includes('offenses-intro'));
  const rest = kinds(applyDevOverrides(mock, '?gh=rest'));
  assert.ok(!rest.includes('calendar'));
  const slides = buildSlides({ github: applyDevOverrides(mock, '?gh=rest').github, hidden: none });
  assert.ok(slides.every((s) => s.kind !== 'beat' || !s.flings));
});

test('slideNumberOf', () => {
  const slides = buildSlides({ github: mock.github, testimony: mock.testimony, hidden: none });
  assert.equal(slideNumberOf(slides, 'intro'), 1);
  assert.equal(slideNumberOf(slides, 'share'), slides.length);
  assert.equal(slideNumberOf(slides, 'connect'), null);
});
