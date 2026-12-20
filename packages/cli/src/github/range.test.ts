import { strict as assert } from 'assert';
import { test } from 'node:test';
import { parseDateInput } from '../util/dateRange';
import { periodPhrase, resolveGitHubRange } from './range';

process.env.TZ = 'UTC';

const NOW = new Date('2026-12-20T12:00:00Z');
const since = (d: string) => parseDateInput(d)!;
const until = (d: string) => parseDateInput(d, true)!;

test('rolling default: local midnight 364 days ago to now, exactly 365 calendar days', () => {
  const r = resolveGitHubRange({}, NOW);
  assert.equal(r.to.getTime(), NOW.getTime());
  assert.equal(r.from.toISOString(), '2025-12-21T00:00:00.000Z');
  assert.deepEqual(r.period, { label: '2026', kind: 'rolling', from: '2025-12-21', to: '2026-12-20', days: 365, clamped: false });
});

test('label rule 1: --year Y is "Y" even when the year is cut at today', () => {
  const r = resolveGitHubRange({ year: 2026 }, NOW);
  assert.equal(r.to.getTime(), NOW.getTime(), 'to never passes now');
  assert.deepEqual(r.period, { label: '2026', kind: 'year', from: '2026-01-01', to: '2026-12-20', days: 354, clamped: false });
  const early = resolveGitHubRange({ year: 2026 }, new Date('2026-01-05T12:00:00Z')).period;
  assert.equal(early.label, '2026');
  assert.equal(early.days, 5);
});

test('leap year: --year 2024 has 366 days and is not clamped', () => {
  const p = resolveGitHubRange({ year: 2024 }, NOW).period;
  assert.deepEqual(p, { label: '2024', kind: 'year', from: '2024-01-01', to: '2024-12-31', days: 366, clamped: false });
});

test('label rule 2: 330+ days with 90% in one year names that year', () => {
  const p = resolveGitHubRange({ since: since('2025-12-01'), until: until('2026-11-30') }, NOW).period;
  assert.equal(p.days, 365);
  assert.equal(p.label, '2026'); // 334 of 365 days in 2026
  assert.equal(p.kind, 'custom');
});

test('label rule 3: 330+ days split across two years', () => {
  const p = resolveGitHubRange({ since: since('2025-06-01'), until: until('2026-05-31') }, NOW).period;
  assert.equal(p.days, 365);
  assert.equal(p.label, '2025–26');
});

test('label rule 4: under 330 days', () => {
  const label = (a: string, b: string) => resolveGitHubRange({ since: since(a), until: until(b) }, NOW).period.label;
  assert.equal(label('2026-05-03', '2026-05-28'), 'May 2026');
  assert.equal(label('2026-03-01', '2026-05-31'), 'Mar–May 2026');
  assert.equal(label('2025-11-10', '2026-02-14'), 'Nov 2025 – Feb 2026');
  const p = resolveGitHubRange({ since: since('2026-03-01'), until: until('2026-05-31') }, NOW).period;
  assert.deepEqual(p, { label: 'Mar–May 2026', kind: 'custom', from: '2026-03-01', to: '2026-05-31', days: 92, clamped: false });
});

test('one-day range', () => {
  const p = resolveGitHubRange({ since: since('2026-05-03'), until: until('2026-05-03') }, NOW).period;
  assert.equal(p.days, 1);
  assert.equal(p.label, 'May 2026');
  assert.equal(p.from, p.to);
});

test('over a year: cut to the last 365 days and marked clamped', () => {
  const r = resolveGitHubRange({ since: since('2024-01-01') }, NOW);
  assert.equal(r.to.getTime(), NOW.getTime());
  assert.deepEqual(r.period, { label: '2026', kind: 'custom', from: '2025-12-21', to: '2026-12-20', days: 365, clamped: true });
  // 366 days without a Feb 29 is still over a year (GitHub rejects the span)
  assert.equal(resolveGitHubRange({ since: since('2025-12-20') }, NOW).period.clamped, true);
  const past = resolveGitHubRange({ since: since('2023-01-01'), until: until('2024-12-31') }, NOW).period;
  assert.deepEqual([past.from, past.to, past.days, past.clamped], ['2024-01-02', '2024-12-31', 365, true]);
});

test('--until alone keeps 365 days; a range wholly in the future falls back to today', () => {
  const p = resolveGitHubRange({ until: until('2026-06-30') }, NOW).period;
  assert.deepEqual([p.from, p.to, p.days, p.kind], ['2025-07-01', '2026-06-30', 365, 'custom']);
  const f = resolveGitHubRange({ year: 2027 }, NOW).period;
  assert.deepEqual([f.from, f.to, f.days, f.label, f.kind], ['2026-12-20', '2026-12-20', 1, 'Dec 2026', 'custom']);
});

test('periodPhrase', () => {
  assert.equal(periodPhrase(resolveGitHubRange({ year: 2026 }, NOW).period), 'in 2026');
  assert.equal(periodPhrase(resolveGitHubRange({}, NOW).period), 'in the last 365 days');
  assert.equal(periodPhrase(resolveGitHubRange({ since: since('2026-03-01') }, NOW).period), 'in this period');
});
