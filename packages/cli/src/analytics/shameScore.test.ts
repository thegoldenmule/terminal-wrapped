import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { computeShameScore, rawShame, shameLabel, sortShame, DEFAULT_SHAME_WEIGHTS } from './shameScore';
import type { ShameItem, SourceId } from './models';

function item(id: string, source: SourceId, severity: 1 | 2 | 3, count: number): ShameItem {
  return { id, source, title: id, stat: `${count}`, summary: '', count, severity, receipts: [] };
}

describe('shameScore', () => {
  test('empty and zero-count items score 0', () => {
    assert.equal(computeShameScore([]), 0);
    assert.equal(computeShameScore([item('typos', 'github', 3, 0)]), 0);
  });

  test('formula: raw = Σ severity × log2(1+count) × weight; score = round(100(1-e^(-raw/100)))', () => {
    // severity 2, count 1023 -> 2 * log2(1024) = 20, weight 1 -> 100*(1-e^-0.2) = 18.13 -> 18
    assert.equal(computeShameScore([item('typos', 'github', 2, 1023)]), 18);
    assert.equal(rawShame([item('typos', 'github', 2, 1023)]), 20);
    // rubber-stamp weight 1.5 -> raw 30 -> 25.92 -> 26
    assert.equal(computeShameScore([item('rubber-stamp', 'github', 2, 1023)]), 26);
    // claude interruptions weighted 1.5 too
    assert.equal(computeShameScore([item('interruptions', 'claude', 2, 1023)]), 26);
    // custom weights override defaults (scoped key wins over bare id)
    assert.equal(computeShameScore([item('rubber-stamp', 'github', 2, 1023)], { 'rubber-stamp': 1 }), 18);
    assert.equal(
      computeShameScore([item('temper', 'claude', 2, 1023)], { temper: 1.5, 'claude:temper': 1 }),
      18,
    );
  });

  test('combined score divides raw by sqrt(sourceCount)', () => {
    const items = [item('typos', 'github', 2, 1023), item('typos', 'claude', 2, 1023)];
    // raw 40 -> 32.97 -> 33
    assert.equal(computeShameScore(items), 33);
    // raw 40 / sqrt(2) = 28.28 -> 24.63 -> 25
    assert.equal(computeShameScore(items, {}, { sourceCount: 2 }), 25);
    assert.equal(computeShameScore(items, {}, { sourceCount: 1 }), 33);
  });

  test('default weights', () => {
    for (const id of ['rubber-stamp', 'merged-red', 'reverted', 'temper', 'ghost-towns', 'interruptions']) {
      assert.equal(DEFAULT_SHAME_WEIGHTS[id], 1.5, id);
    }
  });

  test('score saturates below 100', () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`x${i}`, 'github', 3, 1000));
    const s = computeShameScore(many);
    assert.ok(s <= 100 && s >= 99);
  });

  test('labels', () => {
    assert.equal(shameLabel(0), 'Squeaky Clean');
    assert.equal(shameLabel(14), 'Squeaky Clean');
    assert.equal(shameLabel(15), 'Mildly Chaotic');
    assert.equal(shameLabel(39), 'Mildly Chaotic');
    assert.equal(shameLabel(40), 'Menace');
    assert.equal(shameLabel(69), 'Menace');
    assert.equal(shameLabel(70), 'Legendary Disaster');
    assert.equal(shameLabel(100), 'Legendary Disaster');
  });

  test('sortShame: severity desc, then count desc, stable', () => {
    const items = [
      item('a', 'github', 1, 50),
      item('b', 'claude', 3, 2),
      item('c', 'github', 3, 9),
      item('d', 'claude', 2, 5),
      item('e', 'github', 2, 5),
    ];
    assert.deepEqual(sortShame(items).map((i) => i.id), ['c', 'b', 'd', 'e', 'a']);
    assert.deepEqual(items.map((i) => i.id), ['a', 'b', 'c', 'd', 'e'], 'input not mutated');
  });
});
