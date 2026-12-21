import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GitHubShameId, ShameItem } from '../api/types.ts';
import { chiefMourned, engraving, GRAVE_COLOURS, graveyardHeading, STAND_INS, STONES, tombstones } from './graveyard.ts';
import { contrast, THEMES } from './palette.ts';
import { OFFENSE_THEMES } from './themes.ts';

const item = (id: GitHubShameId, rank: number, stat = `${rank} things`): ShameItem => ({
  id, title: id, stat, summary: '', shareLine: '', count: 1, severity: 1, receipts: [], basis: 'exact', contribution: 1, rank, tier: 'charge',
});
const ids = (items: ShameItem[]) => tombstones(items).map((i) => i.id);

test('tombstones: ghost repos, rotting PRs, ignored reviews, in that order whatever their rank', () => {
  assert.deepEqual(ids([item('ignored-reviews', 1), item('stale-prs', 2), item('draft-forever', 3), item('ghost-towns', 9)]), ['ghost-towns', 'stale-prs', 'ignored-reviews']);
  assert.deepEqual(ids([item('stale-prs', 1), item('ghost-towns', 2)]), ['ghost-towns', 'stale-prs']);
});

test('tombstones: one of the three stands alone; the stand-ins never join it', () => {
  for (const id of STONES) assert.deepEqual(ids([item('draft-forever', 1), item('left-to-die', 2), item(id, 3)]), [id]);
});

test('tombstones: without the three, the best one or two stand-ins, by rank', () => {
  assert.deepEqual(ids([item('draft-forever', 7), item('abandoned-new-repos', 2), item('left-to-die', 4)]), ['abandoned-new-repos', 'left-to-die']);
  assert.deepEqual(ids([item('left-to-die', 4)]), ['left-to-die']);
});

test('tombstones: nothing to bury', () => {
  assert.deepEqual(ids([]), []);
  assert.deepEqual(ids([item('typos', 1), item('ghosted-issues', 2)]), []);
});

test('every graveyard offense can get a stone, and only those can', () => {
  const def = OFFENSE_THEMES.find((t) => t.id === 'graveyard');
  assert.deepEqual([...def!.offenses].sort(), [...STONES, ...STAND_INS].sort());
});

test('the shared stone is the best-ranked; the heading lists every stone', () => {
  const stones = [item('ghost-towns', 5, '12 ghost repos'), item('stale-prs', 2, '4 PRs rotting'), item('ignored-reviews', 8, '5 reviews ignored')];
  assert.equal(chiefMourned(stones).id, 'stale-prs');
  assert.equal(graveyardHeading(stones), '12 ghost repos, 4 PRs rotting, 5 reviews ignored');
  assert.equal(graveyardHeading(stones.slice(0, 1)), '12 ghost repos');
});

test('engraving: number and words split; longer ones are cut smaller', () => {
  const two = engraving('12 ghost repos');
  assert.equal(two.lead, '12');
  assert.equal(two.words, 'ghost repos');
  const four = engraving('1,234 ghost repos');
  assert.equal(four.lead, '1,234');
  assert.ok(four.leadSize < two.leadSize && four.leadSize > two.wordsSize, `${four.leadSize}`);
  assert.ok(engraving('12,345 ghost repos').leadSize < four.leadSize);
  assert.ok(engraving('3 repos abandoned in a week').wordsSize < two.wordsSize);
  assert.deepEqual(engraving('Gone').lead, '');
});

test('colours: the engraving on the stone, and the ground and sky under the text, hold 4.5:1', () => {
  const { stone, engraving: cut, ground, hill } = GRAVE_COLOURS;
  assert.ok(contrast(cut, stone) >= 4.5, contrast(cut, stone).toFixed(2));
  for (const under of [ground, hill, THEMES.night.bg]) {
    assert.ok(contrast(THEMES.night.fg, under) >= 4.5, under);
    assert.ok(contrast(THEMES.night.muted, under) >= 4.5, under);
  }
});
