import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bylineAlt, bylineCaption, bylineSplit, LABEL_INSIDE_MIN } from './byline.ts';

test('the real value and its complement, nothing else', () => {
  const s = bylineSplit(71);
  assert.equal(s.ai.share, 71);
  assert.equal(s.you.share, 29);
  assert.equal(s.ai.text, '71%');
  assert.equal(s.you.text, '29%');
  assert.equal(s.ai.share + s.you.share, 100);
});

test('clamps to 0–100; not a number is 0', () => {
  assert.deepEqual([bylineSplit(130).ai.share, bylineSplit(130).you.share], [100, 0]);
  assert.deepEqual([bylineSplit(-5).ai.share, bylineSplit(-5).you.share], [0, 100]);
  assert.equal(bylineSplit(Number.NaN).ai.share, 0);
  assert.equal(bylineSplit(Number.POSITIVE_INFINITY).ai.share, 0);
});

test('keeps the exact width, labels to one decimal', () => {
  const s = bylineSplit(71.43);
  assert.equal(s.ai.share, 71.43);
  assert.equal(s.ai.text, '71.4%');
  assert.equal(s.you.text, '28.6%');
});

test('a segment too narrow for its label puts it outside', () => {
  assert.equal(bylineSplit(71).you.inside, true);
  assert.equal(bylineSplit(71).ai.inside, true);
  const mostly = bylineSplit(100 - LABEL_INSIDE_MIN + 1);
  assert.equal(mostly.ai.inside, true);
  assert.equal(mostly.you.inside, false);
  const barely = bylineSplit(LABEL_INSIDE_MIN - 1);
  assert.equal(barely.ai.inside, false);
  assert.equal(barely.you.inside, true);
  assert.equal(bylineSplit(LABEL_INSIDE_MIN).ai.inside, true);
});

test('text alternative and caption say what the bar means', () => {
  assert.equal(bylineAlt('Claude', bylineSplit(71)), "71% of your commits credit Claude, 29% don't");
  assert.equal(bylineCaption('Claude'), 'Share of your commits that credit Claude');
});
