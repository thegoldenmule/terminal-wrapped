import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Stats } from '../api/types.ts';
import { applyDevOverrides, scoreLabel } from './devOverrides.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

test('no query: the same object back', () => {
  assert.equal(applyDevOverrides(mock, ''), mock);
});

test('?drop=github,claude removes both and does not touch the input', () => {
  const s = applyDevOverrides(mock, '?drop=github,claude');
  assert.equal(s.github, undefined);
  assert.equal(s.testimony, undefined);
  assert.deepEqual(s.meta.sources, { shell: false, claude: false, github: false });
  assert.ok(mock.github && mock.testimony);
});

test('?quotes=0 removes every quote', () => {
  const s = applyDevOverrides(mock, '?quotes=0');
  assert.ok(JSON.stringify(mock).includes('"quote"'));
  assert.ok(!JSON.stringify(s).includes('"quote"'));
  assert.ok(JSON.stringify(mock).includes('"quotes"'));
  assert.ok(!JSON.stringify(s).includes('"quotes"'));
  assert.equal(s.meta.quotesIncluded, false);
});

test('?gh=partial and ?gh=rest', () => {
  const p = applyDevOverrides(mock, '?gh=partial').github!;
  assert.equal(p.meta.partial, true);
  assert.equal(p.meta.coverage.commits.complete, false);
  const r = applyDevOverrides(mock, '?gh=rest').github!;
  assert.equal(r.meta.source, 'rest');
  assert.deepEqual(r.calendar, []);
  assert.equal(r.story.shape, 'unknown');
  assert.ok(r.story.acts.every((a) => a.beats.every((b) => !b.mark)));
});

test('?quiet=1: quiet shape, totals match the calendar', () => {
  const q = applyDevOverrides(mock, '?quiet=1').github!;
  assert.equal(q.story.shape, 'quiet');
  assert.equal(q.story.acts[0].id, 'quiet-year');
  assert.equal(q.totals.contributions, q.calendar.reduce((a, d) => a + d.count, 0));
});

test('?charges=0 and ?score=N', () => {
  const c = applyDevOverrides(mock, '?charges=0').github!;
  assert.deepEqual(c.shame.items, []);
  assert.equal(c.shame.persona.id, 'clean');
  assert.ok(c.story.acts.every((a) => a.beats.every((b) => b.kind === 'full')));
  assert.equal(c.shame.wrongTally.total, 0);
  assert.equal(c.shame.score, 0);
  assert.equal(c.story.closing, 'Nothing to report. Suspicious.');
  const s = applyDevOverrides(mock, '?score=55').github!;
  assert.equal(s.shame.score, 55);
  assert.equal(s.shame.scoreLabel, 'Menace');
  assert.equal(scoreLabel(14), 'Squeaky Clean');
  assert.equal(scoreLabel(70), 'Legendary Disaster');
});

test('?viewer=0: someone else, no testimony, no shell charges, ranks renumbered', () => {
  const s = applyDevOverrides(mock, '?viewer=0');
  const gh = s.github!;
  assert.equal(gh.meta.isViewer, false);
  assert.notEqual(gh.meta.login, mock.github!.meta.login);
  assert.equal(s.testimony, undefined);
  assert.equal(s.meta.sources.shell, false);
  assert.ok(gh.shame.items.every((i) => !['admin-merges', 'terminal-approvals', 'ci-babysitter'].includes(i.id)));
  assert.ok(gh.shame.items.every((i) => i.receipts.every((r) => r.source === 'github')));
  assert.ok(!JSON.stringify(gh.shame).includes('shell history'));
  assert.deepEqual(gh.shame.items.map((i) => i.rank), gh.shame.items.map((_, i) => i + 1));
  assert.equal(mock.github!.meta.isViewer, true);
});

test('the mock is internally consistent', () => {
  const gh = mock.github!;
  assert.equal(gh.calendar.length, gh.meta.period.days);
  assert.equal(gh.totals.contributions, gh.calendar.reduce((a, d) => a + d.count, 0));
  assert.equal(gh.story.acts.length, 5);
  assert.ok(gh.shame.items.length >= 14);
  assert.deepEqual(gh.shame.items.map((i) => i.rank), gh.shame.items.map((_, i) => i + 1));
  assert.ok(gh.shame.items.every((i) => (i.basis === 'sample') === Boolean(i.footnote)));
  assert.ok(gh.shame.items.some((i) => i.receipts.some((r) => r.private)));
  assert.equal(mock.testimony!.sightings.length, 5);
});
