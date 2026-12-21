import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bubbleGapMs,
  carouselMs,
  chatDelays,
  firstStep,
  humanCalls,
  sightingQuotes,
  terminalDelays,
  terminalGapMs,
  TYPING_MS,
  wrapIndex,
} from './claudeQuotes.ts';

test('sightingQuotes: the list, else the single quote, else nothing', () => {
  assert.deepEqual(sightingQuotes({ quote: 'a', quotes: ['a', 'b'] }), ['a', 'b']);
  assert.deepEqual(sightingQuotes({ quote: 'a' }), ['a']);
  assert.deepEqual(sightingQuotes({ quote: 'a', quotes: [] }), ['a']);
  assert.deepEqual(sightingQuotes({}), []);
});

test('carouselMs: 2.5s + 60ms a character, between 3s and 9s', () => {
  assert.equal(carouselMs(''), 3000);
  assert.equal(carouselMs('x'.repeat(10)), 3100);
  assert.equal(carouselMs('x'.repeat(50)), 5500);
  assert.equal(carouselMs('x'.repeat(120)), 9000);
});

test('wrapIndex wraps both ways', () => {
  assert.equal(wrapIndex(3, 3), 0);
  assert.equal(wrapIndex(-1, 3), 2);
  assert.equal(wrapIndex(1, 3), 1);
  assert.equal(wrapIndex(5, 0), 0);
});

test('gaps: bubbles 0.9–1.4s, terminal entries 0.7–1.2s, longer after longer text', () => {
  assert.equal(bubbleGapMs(''), 900);
  assert.equal(bubbleGapMs('x'.repeat(200)), 1400);
  assert.ok(bubbleGapMs('make it work') < bubbleGapMs('make it work and also make it fast'));
  assert.equal(terminalGapMs(''), 700);
  assert.equal(terminalGapMs('x'.repeat(200)), 1200);
});

test('chatDelays: first bubble at once, one gap per bubble, then typing', () => {
  assert.deepEqual(chatDelays(['a']), [0, 0, TYPING_MS]);
  assert.equal(firstStep(chatDelays(['a'])), 2, 'one prompt: the bubble and the typing indicator at once');
  const d = chatDelays(['a', 'bb', 'ccc']);
  assert.deepEqual(d, [0, bubbleGapMs('a'), bubbleGapMs('bb'), bubbleGapMs('ccc'), TYPING_MS]);
  assert.equal(firstStep(d), 1);
  assert.deepEqual(chatDelays([]), [0, 0, TYPING_MS], 'withheld: one bubble');
});

test('terminalDelays: entries stream, then the caption; one entry is all at once', () => {
  assert.deepEqual(terminalDelays(['a']), [0, 0]);
  assert.equal(firstStep(terminalDelays(['a'])), 2);
  assert.deepEqual(terminalDelays(['a', 'bb']), [0, terminalGapMs('a'), terminalGapMs('bb')]);
});

test('humanCalls', () => {
  assert.equal(humanCalls(1), '1 call to Human');
  assert.equal(humanCalls(4), '4 calls to Human');
});
