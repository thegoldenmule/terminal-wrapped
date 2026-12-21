import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpine, calendarRows, heatLevel, heatThresholds } from './calendar.ts';

function days(from: string, n: number, f: (i: number) => number) {
  const out = [];
  const d = new Date(`${from}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    out.push({ date: d.toISOString().slice(0, 10), count: f(i) });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

test('grid is Sunday-first, covers every day once, totals match', () => {
  const cal = days('2025-12-21', 365, (i) => i % 3);
  const m = buildSpine(cal, []);
  const cells = m.weeks.flat().filter((c) => c !== null);
  assert.equal(cells.length, 365);
  assert.ok(m.weeks.every((w) => w.length === 7));
  assert.equal(m.total, cal.reduce((a, d) => a + d.count, 0));
  assert.equal(m.activeDays, cal.filter((d) => d.count > 0).length);
  // 2025-12-21 is a Sunday
  assert.equal(m.weeks[0][0]?.date, '2025-12-21');
});

test('marks cover days and pack into lanes', () => {
  const cal = days('2026-01-01', 120, () => 1);
  const m = buildSpine(cal, [
    { n: 1, from: '2026-01-10', to: '2026-02-10', label: 'a' },
    { n: 2, from: '2026-01-20', to: '2026-01-20', label: 'b' },
    { n: 3, from: '2026-04-01', to: '2026-04-05', label: 'c' },
  ]);
  const cell = m.weeks.flat().find((c) => c?.date === '2026-01-20');
  assert.deepEqual(cell?.marks, [1, 2]);
  const lane = Object.fromEntries(m.brackets.map((b) => [b.n, b.lane]));
  assert.equal(lane[1], 0);
  assert.equal(lane[2], 1);
  assert.equal(lane[3], 0);
  assert.equal(m.lanes, 2);
  assert.equal(m.brackets.find((b) => b.n === 2)?.single, true);
});

test('a year in two rows: whole weeks, every day once, in order', () => {
  for (const [from, n] of [['2025-12-21', 365], ['2026-01-01', 365], ['2024-01-01', 366]] as const) {
    const cal = days(from, n, (i) => i);
    const rows = calendarRows([...cal].reverse(), 27);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.flat(), cal);
    assert.ok(rows.every((r) => buildSpine(r, []).weeks.length <= 27));
    assert.equal(new Date(`${rows[1][0].date}T00:00:00Z`).getUTCDay(), 0, 'cut at a Sunday');
  }
  assert.equal(calendarRows(days('2026-03-01', 90, () => 1), 27).length, 1);
  assert.deepEqual(calendarRows([], 27), []);
});

test('empty calendar → empty model', () => {
  assert.equal(buildSpine([], []).weeks.length, 0);
});

test('heat levels use quartiles of non-zero days, so one spike does not flatten the rest', () => {
  const t = heatThresholds([0, 1, 2, 3, 4, 5, 6, 7, 8, 500]);
  assert.equal(heatLevel(0, t), 0);
  assert.equal(heatLevel(1, t), 1);
  assert.equal(heatLevel(500, t), 4);
  assert.ok(heatLevel(6, t) >= 3);
});
