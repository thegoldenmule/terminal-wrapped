import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ShameItem, Stats } from '../api/types.ts';
import { applyDevOverrides } from './devOverrides.ts';
import { FIX_LOOP_THEME_ID, laterBy, loopRows, returnPath, type LoopRow } from './fixLoop.ts';
import { themeGroups } from './themes.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

const loopOf = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `fix ${i + 1}`, at: new Date(Date.UTC(2026, 2, 4, 15, i * 6)).toISOString() }));
const texts = (rows: LoopRow[]) => rows.map((r) => r.text);

test('a loop that fits is shown whole, each fix with the time since the one before', () => {
  const rows = loopRows(loopOf(4), 4, 4);
  assert.deepEqual(texts(rows), ['fix 1', 'fix 2', 'fix 3', 'fix 4']);
  assert.deepEqual(rows.map((r) => (r.kind === 'fix' ? r.after : null)), [undefined, '6 min later', '6 min later', '6 min later']);
});

test('a longer one keeps the first and the last, and says how many are missing in the middle', () => {
  assert.deepEqual(texts(loopRows(loopOf(9), 9, 6)), ['fix 1', 'fix 2', 'fix 3', '…3 more fixes…', 'fix 7', 'fix 8', 'fix 9']);
  assert.deepEqual(texts(loopRows(loopOf(9), 9, 4)), ['fix 1', 'fix 2', '…5 more fixes…', 'fix 8', 'fix 9']);
  assert.deepEqual(texts(loopRows(loopOf(5), 5, 4)), ['fix 1', 'fix 2', '…1 more fix…', 'fix 4', 'fix 5']);
  const rows = loopRows(loopOf(9), 9, 4);
  assert.ok(!('after' in rows[3]), 'no time next to the gap: the fix before it is not on the slide');
  assert.equal(rows[4].kind === 'fix' && rows[4].after, '6 min later');
});

test('a loop the CLI already cut counts from its true length', () => {
  const twelve = [...loopOf(20).slice(0, 6), ...loopOf(20).slice(-6)];
  assert.deepEqual(texts(loopRows(twelve, 20, 6)), ['fix 1', 'fix 2', 'fix 3', '…14 more fixes…', 'fix 18', 'fix 19', 'fix 20']);
});

test('the conventional prefix is split off, whatever is left is the subject as written', () => {
  const [a, b] = loopRows([{ title: 'fix(api)!: stop retrying: again' }, { title: 'fix the fix' }], 2, 4);
  assert.deepEqual(a, { kind: 'fix', id: 0, scope: 'fix(api)!:', text: 'stop retrying: again' });
  assert.deepEqual(b, { kind: 'fix', id: 1, scope: '', text: 'fix the fix' });
});

test('a scope that repeats is shortened, a new one is not', () => {
  const rows = loopRows(['fix(api): a', 'fix(api): b', 'fix(web): c', 'fix(web): d', 'fix: e', 'fix: f'].map((title) => ({ title })), 6, 6);
  assert.deepEqual(rows.map((r) => r.kind === 'fix' && r.scope), ['fix(api):', 'fix(…):', 'fix(web):', 'fix(…):', 'fix:', 'fix:']);
});

test('laterBy: whole minutes, never zero, nothing without both times', () => {
  assert.equal(laterBy('2026-03-04T10:00:00-05:00', '2026-03-04T15:47:20Z'), '47 min later');
  assert.equal(laterBy('2026-03-04T10:00:00Z', '2026-03-04T10:00:20Z'), '1 min later');
  assert.equal(laterBy(undefined, '2026-03-04T10:00:20Z'), undefined);
  assert.equal(laterBy('2026-03-04T10:00:00Z', undefined), undefined);
  assert.equal(laterBy('2026-03-04T11:00:00Z', '2026-03-04T10:00:00Z'), undefined);
});

test('the way back leaves the last fix and ends at the first', () => {
  const d = returnPath(30, 6, 12, 312, 10);
  assert.ok(d.startsWith('M30 312 '));
  assert.ok(d.endsWith(' 12 H20'));
  assert.doesNotMatch(returnPath(30, 6, 12, 14, 10), /NaN|-\d/);
});

const heroOf = (stats: Stats) => themeGroups(stats.github!).find((g) => g.def.id === FIX_LOOP_THEME_ID)?.hero;

test('the loop leads its theme whatever its rank; without one the best-ranked offense does', () => {
  const crimes = mock.github!.shame.items.find((i) => i.id === 'commit-crimes') as ShameItem;
  const loop = heroOf(mock)!;
  assert.equal(loop.id, 'fix-spiral');
  assert.ok(crimes.rank < loop.rank, 'the mock has a better-ranked offense, so this means something');
  assert.equal(loop.loop!.length, loop.count);
  const without = structuredClone(mock);
  without.github!.shame.items = without.github!.shame.items.filter((i) => i.id !== 'fix-spiral');
  assert.equal(heroOf(without)!.id, 'commit-crimes');
});

test('no beat is folded into the theme, and ?quotes=0 drops the loop but keeps the offense', () => {
  const group = themeGroups(mock.github!).find((g) => g.def.id === FIX_LOOP_THEME_ID)!;
  assert.ok(group.also.every((l) => l.kind === 'offense'));
  const hero = heroOf(applyDevOverrides(mock, '?quotes=0'))!;
  assert.equal(hero.id, 'fix-spiral');
  assert.ok(!('loop' in hero));
});
