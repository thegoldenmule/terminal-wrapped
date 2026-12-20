import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDateSpan, formatLongDate, formatShortSpan } from './period.ts';

test('long dates and spans', () => {
  assert.equal(formatLongDate('2025-12-21'), 'Dec 21, 2025');
  assert.equal(formatDateSpan('2025-12-21', '2026-12-20'), 'Dec 21, 2025 – Dec 20, 2026');
  assert.equal(formatDateSpan('2026-12-20', '2026-12-20'), 'Dec 20, 2026');
  assert.equal(formatShortSpan('2026-02-04', '2026-02-19'), 'Feb 4 – Feb 19');
});
