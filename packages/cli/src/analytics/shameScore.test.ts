import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { computeShameScore, contributionOf, rankShame, rawShame, shameLabel, SHAME_WEIGHTS, tierOf } from './shameScore';
import { shareCopy } from '../github/detectors/shareCopy';
import type { ShameDraft } from '../github/types';
import type { GitHubShameId } from './models';

const draft = (id: GitHubShameId, severity: 1 | 2 | 3, count: number): ShameDraft => ({
  id,
  title: id,
  stat: `${count} things`,
  summary: '',
  count,
  severity,
  receipts: [],
  basis: 'exact',
  facts: { n: count },
});

const item = (id: GitHubShameId, severity: 1 | 2 | 3, count: number) => ({ id, severity, count });

describe('shameScore', () => {
  test('empty and zero-count items score 0', () => {
    assert.equal(computeShameScore([]), 0);
    assert.equal(computeShameScore([item('typos', 3, 0)]), 0);
  });

  test('formula: raw = Σ severity × log2(1+count) × weight; score = round(100(1-e^(-raw/100)))', () => {
    // severity 2, count 1023 -> 2 * log2(1024) = 20, weight 1 -> 100*(1-e^-0.2) = 18.13 -> 18
    assert.equal(computeShameScore([item('typos', 2, 1023)]), 18);
    assert.equal(rawShame([item('typos', 2, 1023)]), 20);
    // rubber-stamp weight 1.5 -> raw 30 -> 25.92 -> 26
    assert.equal(computeShameScore([item('rubber-stamp', 2, 1023)]), 26);
    // two items add up: raw 40 -> 32.97 -> 33
    assert.equal(computeShameScore([item('typos', 2, 1023), item('fix-spiral', 2, 1023)]), 33);
  });

  test('weights: 1.5 for five ids, 1 otherwise', () => {
    assert.deepEqual(Object.keys(SHAME_WEIGHTS).sort(), ['ghost-towns', 'merged-red', 'reverted', 'rubber-stamp', 'temper']);
    for (const w of Object.values(SHAME_WEIGHTS)) assert.equal(w, 1.5);
  });

  test('score saturates below 100', () => {
    const many = Array.from({ length: 30 }, () => item('typos', 3, 1000));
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
});

describe('rankShame', () => {
  test('contribution = severity × log2(1+count) × weight, 1 dp', () => {
    assert.equal(contributionOf(item('typos', 2, 1023)), 20);
    assert.equal(contributionOf(item('rubber-stamp', 2, 1023)), 30);
    assert.equal(contributionOf(item('typos', 3, 2)), 4.8); // 3 × 1.585
    assert.equal(contributionOf(item('typos', 1, 0)), 0);
  });

  test('sorts by contribution, then severity, then id; ranks from 1; strips facts; adds the share line', () => {
    const ranked = rankShame([
      draft('typos', 1, 3), // 2
      draft('temper', 1, 3), // 3 (weight 1.5)
      draft('late-night', 2, 1), // 2, higher severity than typos
      draft('concessions', 1, 3), // 2, same as typos: id order
    ]);
    assert.deepEqual(ranked.map((i) => i.id), ['temper', 'late-night', 'concessions', 'typos']);
    assert.deepEqual(ranked.map((i) => i.rank), [1, 2, 3, 4]);
    assert.deepEqual(ranked.map((i) => i.contribution), [3, 2, 2, 2]);
    for (const i of ranked) {
      assert.ok(!('facts' in i));
      assert.equal(i.shareLine, shareCopy[i.id]);
    }
  });

  test('tiers: ranks 1-3 count, 4-9 charge, 10+ misdemeanor', () => {
    assert.deepEqual([1, 3, 4, 9, 10, 30].map(tierOf), ['count', 'count', 'charge', 'charge', 'misdemeanor', 'misdemeanor']);
    const ids = Object.keys(shareCopy) as GitHubShameId[];
    const ranked = rankShame(ids.map((id, i) => draft(id, 1, i + 1)));
    assert.equal(ranked.length, 30);
    assert.deepEqual(ranked.slice(0, 4).map((i) => i.tier), ['count', 'count', 'count', 'charge']);
    assert.equal(ranked[8].tier, 'charge');
    assert.equal(ranked[9].tier, 'misdemeanor');
  });

  test('empty in, empty out; score is unchanged by ranking', () => {
    assert.deepEqual(rankShame([]), []);
    const drafts = [draft('typos', 2, 1023), draft('fix-spiral', 2, 1023)];
    assert.equal(computeShameScore(rankShame(drafts)), 33);
  });
});
