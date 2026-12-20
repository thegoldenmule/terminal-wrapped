import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargeAnchorId, rankLabel, splitHeadline, splitStat, wrongTallyLine } from './charges.ts';

test('rank labels and anchors', () => {
  assert.equal(rankLabel(2), '#2');
  assert.equal(chargeAnchorId('friday-merges'), 'charge-friday-merges');
});

test('splitStat', () => {
  assert.deepEqual(splitStat('71% mention Claude'), { lead: '71%', rest: 'mention Claude' });
  assert.deepEqual(splitStat('1,240 crimes'), { lead: '1,240', rest: 'crimes' });
  assert.deepEqual(splitStat('14 --admin merges'), { lead: '14', rest: '--admin merges' });
  assert.deepEqual(splitStat('Self-service'), { lead: '', rest: 'Self-service' });
});

test('wrong tally: hidden under 10, zeros omitted, plurals right', () => {
  const base = { reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0 };
  assert.equal(wrongTallyLine({ ...base, total: 9, concessions: 9 }), null);
  const line = wrongTallyLine({ ...base, total: 11, concessions: 10, reverted: 1 })!;
  assert.equal(line, 'Proven wrong **11** times: 10 concessions, 1 revert.');
  assert.ok(!line.includes(' 0 '));
});

test('splitHeadline leaves dates alone', () => {
  assert.deepEqual(splitHeadline('16 days of silence.'), { lead: '16', rest: 'days of silence.' });
  assert.deepEqual(splitHeadline('3,209 contributions.'), { lead: '3,209', rest: 'contributions.' });
  assert.deepEqual(splitHeadline('2026-02-04: 6 contributions.'), { lead: '', rest: '2026-02-04: 6 contributions.' });
  assert.deepEqual(splitHeadline('Oct 14: 187 contributions.'), { lead: '', rest: 'Oct 14: 187 contributions.' });
});
