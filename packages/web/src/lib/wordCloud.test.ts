import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutCloud, overlaps, relativeSize, type CloudOptions, type CloudWord, type PlacedWord } from './wordCloud.ts';

/** Roughly a system sans: descenders and ascenders only where the word has them. */
const measure: CloudOptions['measure'] = (word, weight) => ({
  width: word.length * (0.5 + weight / 9000),
  ascent: /[bdfhklt]/.test(word) ? 0.73 : 0.53,
  descent: /[gjpqy]/.test(word) ? 0.2 : 0.01,
});
const box = (width: number, height: number): CloudOptions => ({ width, height, minSize: 18, maxSize: 150, colours: 6, measure });

const TYPOS = [
  'definately', 'seperate', 'recieve', 'wierd', 'occured', 'untill', 'thier', 'beleive', 'neccessary', 'tommorow', 'enviroment', 'adress',
  'publically', 'acheive', 'calender', 'concious', 'embarass', 'existance', 'foriegn', 'freind', 'gaurd', 'grammer', 'happend', 'independant',
  'knowlege', 'libary', 'maintainance', 'noticable', 'ocasion', 'persistant', 'prefered', 'privelege', 'realy', 'relevent', 'remeber', 'sentance',
  'similiar', 'strenght', 'suprise', 'truely', 'alwasy', 'befroe', 'diffrent', 'eveything', 'inital', 'instaed', 'langauge', 'mabye', 'peopel',
  'previus', 'problme', 'questoin', 'rigth', 'shoudl', 'somthing', 'thnak', 'whcih', 'writting', 'yeild', 'verison',
];
const list = (n: number, count = (i: number) => (i === 0 ? 9 : i < 4 ? 4 : i < 10 ? 2 : 1)): CloudWord[] =>
  TYPOS.slice(0, n).map((word, i) => ({ word, count: count(i) }));

function check(placed: PlacedWord[], o: CloudOptions, label: string): void {
  placed.forEach((p, i) => {
    assert.ok(p.box.left >= -0.01 && p.box.top >= -0.01 && p.box.right <= o.width + 0.01 && p.box.bottom <= o.height + 0.01, `${label}: ${p.word} leaves the box`);
    assert.ok(p.size >= o.minSize - 0.01, `${label}: ${p.word} at ${p.size}px`);
    for (const q of placed.slice(i + 1)) assert.ok(!overlaps(p.box, q.box), `${label}: ${p.word} on ${q.word}`);
  });
}

test('no word overlaps another or leaves the box, whatever the size and number of words', () => {
  for (const [w, h] of [[342, 380], [640, 600], [700, 300], [280, 260]]) {
    for (const n of [8, 14, 30, 60]) {
      const o = box(w, h);
      const placed = layoutCloud(list(n), o);
      assert.ok(placed.length >= Math.min(8, n), `${w}×${h}, ${n}: ${placed.length} placed`);
      check(placed, o, `${w}×${h}, ${n} words`);
    }
  }
});

test('the same words in the same box always give the same cloud', () => {
  assert.deepEqual(layoutCloud(list(30), box(342, 380)), layoutCloud(list(30), box(342, 380)));
});

test('everything is shown where there is room; else the most frequent words are', () => {
  assert.equal(layoutCloud(list(14), box(342, 380)).length, 14);
  assert.equal(layoutCloud(list(60), box(900, 700)).length, 60);
  const few = layoutCloud(list(60), box(300, 260));
  assert.ok(few.length < 60);
  assert.deepEqual(new Set(few.map((p) => p.word)), new Set(TYPOS.slice(0, few.length)));
});

test('size follows the count: more often is larger, equally often is equally large', () => {
  const placed = layoutCloud(list(20), box(640, 600));
  const size = (i: number) => placed.find((p) => p.word === TYPOS[i])!.size;
  assert.ok(size(0) > size(1) && size(1) > size(5) && size(5) > size(15));
  assert.equal(size(1), size(2));
  assert.equal(size(12), size(19));
  assert.equal(relativeSize(4, 1), 2);
  assert.ok(relativeSize(1000, 1) < 3);
});

test('a few weights and colours; some words upright, never a long one, most lying flat', () => {
  const placed = layoutCloud(list(20), box(640, 600));
  assert.ok(new Set(placed.map((p) => p.weight)).size >= 3);
  assert.ok(new Set(placed.map((p) => p.colour)).size >= 4);
  const upright = placed.filter((p) => p.upright);
  assert.ok(upright.length >= 1 && upright.length <= placed.length / 2);
  assert.ok(upright.every((p) => p.word.length <= 9));
});

test('nothing to place: no words, or no box yet', () => {
  assert.deepEqual(layoutCloud([], box(300, 300)), []);
  assert.deepEqual(layoutCloud(list(8), box(0, 0)), []);
});
