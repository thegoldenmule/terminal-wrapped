import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeSpot, badgeTouches, biggestWords, cloudWithBadge, type Badge, type Spot } from './badgeSpot.ts';
import { overlaps, type CloudOptions, type CloudWord, type PlacedWord, type Rect } from './wordCloud.ts';

/** Roughly a system sans, as in wordCloud.test.ts. */
const measure: CloudOptions['measure'] = (word, weight) => ({
  width: word.length * (0.5 + weight / 9000),
  ascent: /[bdfhklt]/.test(word) ? 0.73 : 0.53,
  descent: /[gjpqy]/.test(word) ? 0.2 : 0.01,
});
const TYPOS = [
  'becuase', 'definately', 'seperate', 'recieve', 'wierd', 'occured', 'untill', 'thier', 'beleive', 'neccessary', 'tommorow', 'enviroment',
  'adress', 'acheive', 'calender', 'concious', 'embarass', 'existance', 'foriegn', 'freind', 'gaurd', 'grammer', 'happend', 'independant',
];
/** One word far ahead, a few at the top together, or all alike. */
const COUNTS: ((i: number) => number)[] = [(i) => (i === 0 ? 30 : i < 4 ? 4 : 1), (i) => (i < 3 ? 9 : i < 10 ? 3 : 1), () => 1];

const SMALL: Badge = { width: 270, height: 136, angle: -6, edge: 5 };
const LARGE: Badge = { width: 380, height: 172, angle: -6, edge: 5 };
/** The cloud's box in each window, and the badge there. */
const WINDOWS: [string, number, number, Badge][] = [
  ['1024×768', 515, 541, LARGE], ['1280×800', 588, 573, LARGE], ['1440×900', 588, 673, LARGE], ['1728×1117', 588, 890, LARGE],
  ['1920×1080', 588, 853, LARGE], ['1280×720', 588, 493, LARGE], ['1280×600', 588, 373, LARGE], ['768×1024', 688, 581, SMALL],
  ['390×844', 342, 501, SMALL], ['430×932', 382, 569, SMALL], ['375×667', 327, 324, SMALL],
];

/** The badge's corners, turned about its middle, and points all over it and its outline. */
function points(spot: Spot, b: Badge): [number, number][] {
  const a = (b.angle * Math.PI) / 180;
  const out: [number, number][] = [];
  for (let i = 0; i <= 60; i++) {
    for (let j = 0; j <= 30; j++) {
      const x = (i / 60 - 0.5) * (b.width + 2 * b.edge);
      const y = (j / 30 - 0.5) * (b.height + 2 * b.edge);
      out.push([spot.x + x * Math.cos(a) - y * Math.sin(a), spot.y + x * Math.sin(a) + y * Math.cos(a)]);
    }
  }
  return out;
}
const within = ([x, y]: [number, number], r: Rect) => x > r.left && x < r.right && y > r.top && y < r.bottom;

test('in every window, with 8, 13 or 24 words, the badge is on the cloud, inside its box, and never on the biggest word', () => {
  for (const [name, width, height, badge] of WINDOWS) {
    for (const n of [8, 13, 24]) {
      COUNTS.forEach((count, k) => {
        const label = `${name}, ${n} words, counts ${k}`;
        const words: CloudWord[] = TYPOS.slice(0, n).map((word, i) => ({ word, count: count(i) }));
        const { placed, spot } = cloudWithBadge(words, { width, height, minSize: 18, maxSize: 150, colours: 6, measure }, badge);
        const at = points(spot, badge);
        for (const [x, y] of at) assert.ok(x >= -0.01 && y >= -0.01 && x <= width + 0.01 && y <= height + 0.01, `${label}: leaves the box`);
        const biggest = biggestWords(placed, words);
        assert.equal(biggest[0].word, words[0].word);
        assert.equal(biggest[0].size, Math.max(...placed.map((p) => p.size)));
        for (const p of biggest) {
          assert.ok(!at.some((q) => within(q, p.box)), `${label}: on ${p.word}`);
          assert.ok(!badgeTouches(spot, badge, p.box, badge.edge), `${label}: touches ${p.word}`);
        }
        assert.ok(placed.some((p) => at.some((q) => within(q, p.box))), `${label}: on no word`);
        placed.forEach((p, i) => placed.slice(i + 1).forEach((q) => assert.ok(!overlaps(p.box, q.box), `${label}: ${p.word} on ${q.word}`)));
      });
    }
  }
});

test('words tied for the largest type are all left alone where there is room', () => {
  const words = TYPOS.slice(0, 13).map((word, i) => ({ word, count: COUNTS[1](i) }));
  const o: CloudOptions = { width: 588, height: 673, minSize: 18, maxSize: 150, colours: 6, measure };
  const { placed, spot } = cloudWithBadge(words, o, LARGE);
  for (const p of placed.filter((q) => ['becuase', 'definately', 'seperate'].includes(q.word))) assert.ok(!badgeTouches(spot, LARGE, p.box, LARGE.edge), p.word);
});

test('the same cloud always gets the badge in the same spot', () => {
  const o: CloudOptions = { width: 588, height: 573, minSize: 18, maxSize: 150, colours: 6, measure };
  const words = TYPOS.map((word, i) => ({ word, count: COUNTS[0](i) }));
  assert.deepEqual(cloudWithBadge(words, o, LARGE), cloudWithBadge(words, o, LARGE));
});

test('badgeTouches: the turned corners count, not the box around them', () => {
  const badge: Badge = { width: 100, height: 100, angle: 45, edge: 0 };
  const spot = { x: 0, y: 0 };
  assert.ok(badgeTouches(spot, badge, { left: 60, top: -5, right: 80, bottom: 5 }));
  assert.ok(!badgeTouches(spot, badge, { left: 55, top: 55, right: 70, bottom: 70 }));
  assert.ok(badgeTouches(spot, badge, { left: 55, top: 55, right: 70, bottom: 70 }, 30));
});

test('no spot: no words, or a box the biggest word fills', () => {
  assert.equal(badgeSpot([], { width: 500, height: 500 }, SMALL, []), null);
  const word = { word: 'x', size: 100, box: { left: 0, top: 0, right: 500, bottom: 500 } } as PlacedWord;
  assert.equal(badgeSpot([word], { width: 500, height: 500 }, SMALL, [word]), null);
});
