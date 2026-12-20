import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNumber,
  formatCompact,
  formatPercent,
  formatHour,
  formatDuration,
  parseYmd,
  formatDateShort,
  formatRelative,
  formatDateRange,
  weeksSpan,
  humanizeId,
  pluralize,
} from './format.ts';

test('formatNumber groups', () => {
  assert.equal(formatNumber(12847), '12,847');
  assert.equal(formatNumber(0), '0');
});

test('formatCompact', () => {
  assert.equal(formatCompact(9999), '9,999');
  assert.equal(formatCompact(12847), '12.8K');
  assert.equal(formatCompact(2_400_000), '2.4M');
  assert.equal(formatCompact(1_470_000_000), '1.47B');
  assert.equal(formatCompact(1_468_123_456), '1.47B');
  assert.equal(formatCompact(123_456), '123K');
  assert.equal(formatCompact(999_999), '1M');
});

test('formatPercent', () => {
  assert.equal(formatPercent(0.4249), '42%');
  assert.equal(formatPercent(0.4249, 1), '42.5%');
  assert.equal(formatPercent(1), '100%');
});

test('formatHour', () => {
  assert.equal(formatHour(0), '12 AM');
  assert.equal(formatHour(3), '3 AM');
  assert.equal(formatHour(12), '12 PM');
  assert.equal(formatHour(15), '3 PM');
});

test('formatDuration', () => {
  assert.equal(formatDuration(312), '5h 12m');
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(180), '3h');
});

test('parseYmd builds a local date', () => {
  const d = parseYmd('2026-09-17');
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 8);
  assert.equal(d.getDate(), 17);
});

test('formatDateShort', () => {
  assert.equal(formatDateShort('2026-09-17', '2026-12-08T12:00:00.000Z'), 'Sep 17');
  assert.equal(formatDateShort('2025-09-17', '2026-12-08T12:00:00.000Z'), 'Sep 17, 2025');
  assert.equal(formatDateShort('2026-01-01'), 'Jan 1');
});

test('formatRelative', () => {
  const ref = '2026-12-08T12:00:00.000Z';
  assert.equal(formatRelative('2026-12-08T06:00:00.000Z', ref), 'today');
  assert.equal(formatRelative('2026-12-07T06:00:00.000Z', ref), 'yesterday');
  assert.equal(formatRelative('2026-12-03T12:00:00.000Z', ref), '5 days ago');
  assert.equal(formatRelative('2026-11-17T12:00:00.000Z', ref), '3 weeks ago');
  assert.equal(formatRelative('2026-08-10T12:00:00.000Z', ref), '4 months ago');
  assert.equal(formatRelative('2024-11-01T12:00:00.000Z', ref), '2 years ago');
});

test('formatDateRange', () => {
  assert.equal(formatDateRange('2026-01-01', '2026-12-07'), '2026');
  assert.equal(formatDateRange('2025-03-01', '2026-12-07'), 'Mar 2025 - Dec 2026');
  assert.equal(formatDateRange(undefined, undefined), '');
  assert.equal(formatDateRange('2026-01-01T00:00:00', undefined), 'Since Jan 2026');
});

test('weeksSpan clamps to 12..53', () => {
  assert.equal(weeksSpan('2026-01-01', '2026-12-07'), 49);
  assert.equal(weeksSpan('2026-12-01', '2026-12-07'), 12);
  assert.equal(weeksSpan('2020-01-01', '2026-12-07'), 53);
  assert.equal(weeksSpan(undefined, '2026-12-07'), 53);
});

test('humanizeId', () => {
  assert.equal(humanizeId('rubber-stamp'), 'Rubber stamp');
  assert.equal(humanizeId('abandonedProjects'), 'Abandoned projects');
  assert.equal(humanizeId('commit-crimes'), 'Commit crimes');
});

test('pluralize', () => {
  assert.equal(pluralize(1, 'session'), 'session');
  assert.equal(pluralize(2, 'session'), 'sessions');
  assert.equal(pluralize(0, 'mouse', 'mice'), 'mice');
});
