import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { axisScores, buildPersona, CHARGE_AXIS, PERSONAS } from './persona';
import type { GitHubShameId, ShameItem } from './models';

const item = (id: GitHubShameId, contribution: number): ShameItem => ({
  id,
  title: id,
  stat: '1 thing',
  summary: '',
  shareLine: '',
  count: 1,
  severity: 1,
  receipts: [],
  basis: 'exact',
  contribution,
  rank: 1,
  tier: 'count',
});

describe('persona', () => {
  test('axis score = best contribution + half the second best', () => {
    const s = axisScores([item('force-pushes', 10), item('cowboy-merge', 6), item('admin-merges', 4), item('late-night', 3)]);
    assert.equal(s.outlaw, 13);
    assert.equal(s.vampire, 3);
    assert.equal(s.ghost, 0);
  });

  test('highest axis wins and gets its name, line and sentence', () => {
    const p = buildPersona([item('ghost-towns', 12), item('force-pushes', 5)], 60, '2026');
    assert.equal(p.id, 'undertaker');
    assert.equal(p.name, 'The Undertaker');
    assert.equal(p.line, PERSONAS.undertaker.line);
    assert.equal(p.sentence, 'Archive one repo a day until the grief passes.');
  });

  test("The Outlaw's resolution stops at --force", () => {
    assert.equal(buildPersona([item('force-pushes', 10)], 50, '2026').sentence, 'Go 90 days without --force.');
  });

  test("The Outlaw's line carries the wrapped year; no line keeps a placeholder", () => {
    const line = (year: string) => buildPersona([item('force-pushes', 10)], 50, year).line;
    assert.equal(line('2026'), 'Follows the best practices 2026 has to offer.');
    assert.equal(line('2027'), 'Follows the best practices 2027 has to offer.');
    assert.equal(line('2025–26'), 'Follows the best practices 2025–26 has to offer.');
    for (const id of Object.keys(CHARGE_AXIS) as GitHubShameId[]) assert.doesNotMatch(buildPersona([item(id, 10)], 50, '2026').line, /[{}]/, id);
  });

  test('ties follow the table order', () => {
    assert.equal(buildPersona([item('late-night', 8), item('force-pushes', 8)], 50, '2026').id, 'outlaw');
    assert.equal(buildPersona([item('typos', 8), item('ai-coauthor', 8)], 50, '2026').id, 'robot-manager');
    assert.equal(buildPersona([item('ai-coauthor', 8), item('typos', 8)], 50, '2026').id, 'robot-manager', 'input order does not matter');
  });

  test('side rule: runner-up at 30% or more of the winner', () => {
    assert.equal(buildPersona([item('force-pushes', 10), item('late-night', 3)], 50, '2026').sideOf, 'The Vampire');
    assert.equal(buildPersona([item('force-pushes', 10), item('late-night', 2.9)], 50, '2026').sideOf, undefined);
    assert.equal(buildPersona([item('force-pushes', 10), item('late-night', 3.1)], 50, '2026').sideOf, 'The Vampire');
    assert.equal(buildPersona([item('force-pushes', 10)], 50, '2026').sideOf, undefined);
  });

  test('clean: no items, or score under 15, and never a side', () => {
    const clean = buildPersona([], 0, '2026');
    assert.equal(clean.id, 'clean');
    assert.equal(clean.name, 'Suspiciously Clean');
    assert.equal(clean.sentence, 'Make one mistake publicly. For morale.');
    const low = buildPersona([item('force-pushes', 10), item('late-night', 9)], 14, '2026');
    assert.equal(low.id, 'clean');
    assert.equal(low.sideOf, undefined);
    assert.equal(buildPersona([item('force-pushes', 10)], 15, '2026').id, 'outlaw');
  });

  test('every persona except clean has at least one charge', () => {
    const axes = new Set(Object.values(CHARGE_AXIS));
    for (const id of Object.keys(PERSONAS)) assert.equal(axes.has(id as never), id !== 'clean', id);
  });
});
