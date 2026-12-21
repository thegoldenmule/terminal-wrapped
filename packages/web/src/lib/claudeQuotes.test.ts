import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  callsPerWord,
  MIN_WORK_PCT,
  PROMPT_TO_WORK_MS,
  PUNCHLINE_BEAT_MS,
  tallyLabel,
  tallyLines,
  WORK_TO_NEXT_MS,
  workDelays,
  workEntries,
  workWidthPct,
  bubbleGapMs,
  carouselMs,
  chatDelays,
  firstStep,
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

test('terminalDelays with a beat: only the closing line waits longer, one entry included', () => {
  const beat = PUNCHLINE_BEAT_MS;
  assert.deepEqual(terminalDelays(['a', 'bb'], beat), [0, terminalGapMs('a'), terminalGapMs('bb') + beat]);
  assert.deepEqual(terminalDelays(['a'], beat), [0, beat]);
  assert.equal(firstStep(terminalDelays(['a'], beat)), 1, 'the entry at once, then the line');
  assert.deepEqual(terminalDelays([], beat), [0, beat], 'withheld: one entry');
});

// ------------------------------------------------------------ work thread

test('workEntries: quotes paired with quoteToolCalls, else nothing', () => {
  assert.deepEqual(workEntries({ quotes: ['ship', 'fix it'], quoteToolCalls: [63, 21] }), [
    { text: 'ship', toolCalls: 63 },
    { text: 'fix it', toolCalls: 21 },
  ]);
  assert.deepEqual(workEntries({ quotes: ['ship', 'fix it'], quoteToolCalls: [63] }), [], 'misaligned');
  assert.deepEqual(workEntries({ quotes: ['ship'] }), []);
  assert.deepEqual(workEntries({}), [], '--no-quotes');
});

test('workWidthPct: against the largest, floored, whole percent', () => {
  assert.equal(workWidthPct(90, 90), 100);
  assert.equal(workWidthPct(45, 90), 50);
  assert.equal(workWidthPct(81, 90), 90);
  assert.equal(workWidthPct(28, 90), 31);
  assert.equal(workWidthPct(20, 90), MIN_WORK_PCT);
  assert.equal(workWidthPct(0, 0), 100);
});

test('callsPerWord: rounded, one decimal below one half', () => {
  assert.equal(callsPerWord({ words: 17, toolCalls: 270 }), 16); // 15.88
  assert.equal(callsPerWord({ words: 4, toolCalls: 50 }), 13); // 12.5 rounds up
  assert.equal(callsPerWord({ words: 0, toolCalls: 20 }), 20);
  assert.equal(callsPerWord({ words: 10, toolCalls: 3 }), 0.3);
});

test('tallyLines: en-US numbers in bold, singulars', () => {
  assert.deepEqual(tallyLines({ count: 1234, words: 2500, toolCalls: 61000 }), [
    'You did this **1,234** times.',
    '**2,500 words** from you. **61,000 tool calls** from Claude.',
    "That's **24** tool calls per word.",
  ]);
  assert.deepEqual(tallyLines({ count: 1, words: 1, toolCalls: 1 }), [
    'You did this **once**.',
    '**1 word** from you. **1 tool call** from Claude.',
    "That's **1** tool call per word.",
  ]);
  assert.equal(
    tallyLabel({ count: 6, words: 17, toolCalls: 270 }),
    "You did this 6 times. 17 words from you. 270 tool calls from Claude. That's 16 tool calls per word.",
  );
});

test('workDelays: prompt, block, prompt, block, then the tally', () => {
  assert.deepEqual(workDelays(2), [0, PROMPT_TO_WORK_MS, WORK_TO_NEXT_MS, PROMPT_TO_WORK_MS, WORK_TO_NEXT_MS]);
  assert.equal(workDelays(4).length, 2 * 4 + 1);
  assert.equal(firstStep(workDelays(3)), 1, 'the first prompt at once');
  assert.deepEqual(workDelays(0), [0]);
  assert.equal(firstStep(workDelays(0)), 1, 'no entries: the tally at once');
});
