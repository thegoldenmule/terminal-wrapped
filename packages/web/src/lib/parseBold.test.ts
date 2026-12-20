import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBold } from './parseBold.ts';

const b = (text: string) => ({ text, bold: true });
const t = (text: string) => ({ text, bold: false });

test('bolds a simple run', () => {
  assert.deepEqual(parseBold('You ran **git** 3,421 times.'), [t('You ran '), b('git'), t(' 3,421 times.')]);
});

test('keeps in-word masked swears literal inside bold', () => {
  assert.deepEqual(parseBold('**37** meltdowns. Your favorite word: **f**k**.'), [
    b('37'),
    t(' meltdowns. Your favorite word: '),
    b('f**k'),
    t('.'),
  ]);
});

test('multiple bold runs with spaces', () => {
  assert.deepEqual(parseBold('**2 words** → **48,210 tokens**'), [b('2 words'), t(' → '), b('48,210 tokens')]);
});

test('sandwiched ** is literal', () => {
  assert.deepEqual(parseBold('rate is 5**2'), [t('rate is 5**2')]);
});

test('unclosed delimiter is re-emitted literally', () => {
  assert.deepEqual(parseBold('**unclosed'), [t('**unclosed')]);
});

test('runs longer than 2 are literal', () => {
  assert.deepEqual(parseBold('b******t'), [t('b******t')]);
});

test('HTML stays literal text', () => {
  assert.deepEqual(parseBold('<img src=x onerror=alert(1)>'), [t('<img src=x onerror=alert(1)>')]);
});

test('empty string → no segments', () => {
  assert.deepEqual(parseBold(''), []);
});

test('unclosed trailing delimiter after a closed pair', () => {
  assert.deepEqual(parseBold('**a** and **b'), [b('a'), t(' and **b')]);
});
