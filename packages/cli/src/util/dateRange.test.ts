import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { resolveDateRange, isInRange, parseDateInput, formatLocalDate, isUnbounded } from './dateRange';
import { filterEventsByDate } from '../history/parser';
import { calculateStats } from '../analytics';
import type { CommandEvent } from '../history/models';

describe('dateRange', () => {
  test('year resolves to local calendar bounds and wins over since/until', () => {
    const r = resolveDateRange({ year: 2025, since: new Date(2020, 0, 1) });
    assert.equal(r.since!.getTime(), new Date(2025, 0, 1, 0, 0, 0, 0).getTime());
    assert.equal(r.until!.getTime(), new Date(2025, 11, 31, 23, 59, 59, 999).getTime());
  });

  test('since/until pass through; invalid dates dropped', () => {
    const since = new Date(2025, 5, 1);
    assert.deepEqual(resolveDateRange({ since }), { since });
    assert.deepEqual(resolveDateRange({ since: new Date('nope') }), {});
    assert.ok(isUnbounded(resolveDateRange({})));
  });

  test('isInRange is inclusive and keeps undefined dates', () => {
    const r = resolveDateRange({ year: 2025 });
    assert.ok(isInRange(new Date(2025, 0, 1), r));
    assert.ok(isInRange(new Date(2025, 11, 31, 23, 59, 59, 999), r));
    assert.ok(!isInRange(new Date(2024, 11, 31, 23, 59, 59, 999), r));
    assert.ok(!isInRange(new Date(2026, 0, 1), r));
    assert.ok(isInRange(undefined, r));
    assert.ok(isInRange(new Date(1990, 0, 1), {}));
  });

  test('parseDateInput: local day bounds for bare dates', () => {
    assert.equal(parseDateInput('2025-06-30')!.getTime(), new Date(2025, 5, 30).getTime());
    assert.equal(parseDateInput('2025-06-30', true)!.getTime(), new Date(2025, 5, 30, 23, 59, 59, 999).getTime());
    assert.equal(parseDateInput('garbage'), undefined);
    assert.equal(parseDateInput(undefined), undefined);
    assert.equal(parseDateInput('2025-06-30T12:00:00Z')!.toISOString(), '2025-06-30T12:00:00.000Z');
    assert.equal(formatLocalDate(new Date(2025, 0, 5)), '2025-01-05');
  });

  test('parser and analytics filters share the same semantics', () => {
    const mk = (d?: Date): CommandEvent => ({ command: 'ls', argv: ['ls'], rawLine: 'ls', shell: 'zsh', timestamp: d });
    const events = [mk(new Date(2024, 11, 31, 23)), mk(new Date(2025, 3, 1)), mk(undefined), mk(new Date(2026, 0, 1))];
    const filtered = filterEventsByDate(events, { year: 2025 });
    assert.equal(filtered.length, 2);
    assert.equal(calculateStats(events, { year: 2025 }).meta.totalCommands, 2);
    assert.equal(calculateStats(filtered, { year: 2025, preFiltered: true }).meta.totalCommands, 2);
  });
});
