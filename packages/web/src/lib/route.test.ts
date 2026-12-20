import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_HASH, clampSlide, parseHash, slideHash, slideParam } from './route.ts';

test('parseHash', () => {
  assert.equal(parseHash(''), null);
  assert.equal(parseHash('#'), null);
  assert.deepEqual(parseHash('#/7'), { view: 'deck', slide: 7 });
  assert.deepEqual(parseHash('#/0'), { view: 'deck', slide: 1 });
  assert.deepEqual(parseHash(ALL_HASH), { view: 'all' });
  assert.deepEqual(parseHash('#charge-friday-merges'), { view: 'all' });
  assert.equal(parseHash('#share'), null);
  assert.equal(parseHash('#/seven'), null);
});

test('slideParam and slideHash', () => {
  assert.equal(slideParam('?slide=12&drop=claude'), 12);
  assert.equal(slideParam('?slide=0'), 1);
  assert.equal(slideParam('?slide=abc'), null);
  assert.equal(slideParam(''), null);
  assert.equal(slideHash(3), '#/3');
});

test('clampSlide', () => {
  assert.equal(clampSlide(40, 22), 22);
  assert.equal(clampSlide(-3, 22), 1);
  assert.equal(clampSlide(5, 0), 1);
});
