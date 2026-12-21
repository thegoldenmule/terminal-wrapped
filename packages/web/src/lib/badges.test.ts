import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ShameItem, Stats } from '../api/types.ts';
import {
  BADGE_MIN_PX, BADGE_SIDE, badgeAfterKey, badgeGrid, badgeIconFor, badgesFor, CLASS_SIDE, METAL_PLATE, stepBack, stepBadge,
} from './badges.ts';
import { COPY } from './copy.ts';
import { applyDevOverrides } from './devOverrides.ts';
import { CARD_INK } from './gameCard.ts';
import { contrast } from './palette.ts';
import { MISSPELLINGS_MIN } from './slides.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const mock = JSON.parse(read('../../public/stats.json')) as Stats;
const words = (n: number) => ({ misspellings: Array.from({ length: n }, (_, i) => ({ word: `wrod${i}`, fix: 'word', count: 1 })) });

/** Every id of the GitHubShameId union, from its source. */
const OFFENSE_IDS = [...(/type GitHubShameId =([^;]+);/.exec(read('../api/types.ts'))?.[1] ?? '').matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);

test('every offense id has its own icon, drawn in BadgeIcons.tsx; an unknown id gets the generic one', () => {
  assert.ok(OFFENSE_IDS.length >= 30, `${OFFENSE_IDS.length} ids`);
  const art = read('../components/deck/BadgeIcons.tsx');
  for (const id of [...OFFENSE_IDS, 'generic', 'spelling']) {
    assert.equal(badgeIconFor(id), id);
    assert.match(art, new RegExp(`^  (?:'${id}'|${id}): \\(`, 'm'), id);
  }
  for (const id of ['', 'yak-shaving', 'toString', 'constructor']) assert.equal(badgeIconFor(id), 'generic', id);
});

test('one badge per offense, best first, then the misspellings', () => {
  const { items } = mock.github!.shame;
  const badges = badgesFor(mock.github!, mock.testimony);
  assert.equal(badges.length, items.length + 1);
  assert.deepEqual(badges.slice(0, -1).map((b) => b.key), [...items].sort((a, b) => a.rank - b.rank).map((i) => i.id));
  assert.deepEqual(badges.slice(0, -1).map((b) => b.tag), items.map((_, i) => `#${i + 1}`));
  assert.equal(new Set(badges.map((b) => b.key)).size, badges.length);
  assert.deepEqual([0, 2, 3, 8, 9, 18].map((i) => badges[i].metal), ['gold', 'gold', 'silver', 'silver', 'bronze', 'bronze']);
  // whatever order they come in
  assert.deepEqual(badgesFor({ shame: { ...mock.github!.shame, items: [...items].reverse() } }, mock.testimony), badges);
});

test('what a badge says: rank among the offenses, the share line and never the summary, the paper trail', () => {
  const badges = badgesFor(mock.github!, mock.testimony);
  const n = mock.github!.shame.items.length;
  const item = mock.github!.shame.items.find((i) => i.id === 'cowboy-merge') as ShameItem;
  const cowboy = badges.find((b) => b.key === 'cowboy-merge')!;
  assert.equal(cowboy.name, `Cowboy Merger, rank ${item.rank} of ${n}`);
  assert.equal(cowboy.rank, `Rank #${item.rank} of ${n}`);
  assert.equal(cowboy.stat, item.stat);
  assert.equal(cowboy.line, item.shareLine);
  assert.equal(cowboy.href, '#charge-cowboy-merge');
  assert.equal(cowboy.sampled, true);
  assert.equal(badges.find((b) => b.key === 'ghost-towns')!.sampled, false);
  for (const i of mock.github!.shame.items) assert.ok(!JSON.stringify(badges).includes(i.summary), i.id);
});

test('the misspellings badge comes with their slide: no rank, no count, no paper trail', () => {
  const last = badgesFor(mock.github!, words(MISSPELLINGS_MIN)).at(-1)!;
  assert.equal(last.title, COPY.achievementName);
  assert.equal(last.metal, 'sticker');
  assert.equal(last.stat, undefined);
  assert.equal(last.href, undefined);
  assert.doesNotMatch(last.name, /rank/);
  for (const t of [undefined, {}, words(MISSPELLINGS_MIN - 1)]) {
    assert.ok(badgesFor(mock.github!, t).every((b) => b.metal !== 'sticker'));
  }
});

test('no offenses, no badges, misspellings or not', () => {
  const clean = applyDevOverrides(mock, '?charges=0');
  assert.deepEqual(badgesFor(clean.github!, clean.testimony), []);
});

test('the grid holds every badge at 44px or more in the card at each size, and never outgrows its box', () => {
  // the grid's box on the card at 1280×800, 1440×900 and 390×844
  for (const [w, h] of [[467, 467], [464, 513], [321, 470]]) {
    for (let n = 1; n <= 32; n++) {
      const { columns, cell, gap } = badgeGrid(n, w, h);
      const rows = Math.ceil(n / columns);
      assert.ok(cell >= BADGE_MIN_PX, `${n} in ${w}×${h}: ${cell}`);
      assert.ok(gap >= 0 && columns * cell <= w && rows * cell + (rows - 1) * gap <= h, `${n} in ${w}×${h}`);
    }
  }
  assert.equal(badgeGrid(32, 100, 100).cell, BADGE_MIN_PX, 'never smaller, even with no room');
  assert.equal(badgeGrid(1, 450, 480).columns, 1);
});

test('arrow keys walk the grid and stop at its edges', () => {
  const go = (key: string, at: number) => badgeAfterKey(key, at, 17, 4);
  assert.deepEqual([go('ArrowRight', 0), go('ArrowLeft', 5), go('ArrowDown', 1), go('ArrowUp', 6)], [1, 4, 5, 2]);
  assert.deepEqual([go('ArrowLeft', 0), go('ArrowRight', 16), go('ArrowDown', 14), go('ArrowUp', 2)], [0, 16, 14, 2]);
  assert.deepEqual([go('Home', 9), go('End', 9), go('ArrowDown', -1), go('a', 3)], [0, 16, 0, null]);
});

test('Back closes the open badge, then turns the card; next and previous go round', () => {
  assert.deepEqual(stepBack({ side: 'badges', open: 3 }), BADGE_SIDE);
  assert.deepEqual(stepBack(BADGE_SIDE), CLASS_SIDE);
  assert.deepEqual(stepBack(CLASS_SIDE), CLASS_SIDE);
  assert.deepEqual([stepBadge(0, -1, 17), stepBadge(16, 1, 17), stepBadge(4, 1, 17), stepBadge(0, 1, 1)], [16, 0, 5, 0]);
});

test('the rank reads on every metal', () => {
  for (const [metal, plate] of Object.entries(METAL_PLATE)) assert.ok(contrast(CARD_INK, plate) >= 4.5, metal);
});
