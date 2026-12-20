import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLEEP_RE, splitBleeps } from './bleep.ts';

test('detects masked swears', () => {
  assert.deepEqual(splitBleeps('why the f**k is this w*f'), [
    { text: 'why the ', bleep: false },
    { text: 'f**k', bleep: true },
    { text: ' is this ', bleep: false },
    { text: 'w*f', bleep: true },
  ]);
});

test('long masks and case-insensitive', () => {
  assert.deepEqual(splitBleeps('B******T!'), [
    { text: 'B******T', bleep: true },
    { text: '!', bleep: false },
  ]);
});

test('leaves math and plain text alone', () => {
  assert.deepEqual(splitBleeps('rate is 5**2'), [{ text: 'rate is 5**2', bleep: false }]);
  assert.deepEqual(splitBleeps('hello world'), [{ text: 'hello world', bleep: false }]);
  assert.deepEqual(splitBleeps(''), []);
});

test('bare asterisks are not bleeps', () => {
  assert.deepEqual(splitBleeps('**** off'), [{ text: '**** off', bleep: false }]);
});

test('repeated calls are stateless despite the global regex', () => {
  assert.equal(splitBleeps('s**t').length, 1);
  assert.equal(splitBleeps('s**t').length, 1);
  assert.ok(BLEEP_RE.flags.includes('g'));
});
