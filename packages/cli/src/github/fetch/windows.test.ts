import { strict as assert } from 'assert';
import { test } from 'node:test';
import { NOW } from '../__fixtures__/factories';
import { endOfDay, groupWindows, periodMonths, resolveGitHubRange, sampleWindows, spreadOrder, ymd, type SampleWindow } from '../range';
import { GhCallError } from '../runner/errors';
import { coverageNote } from '../util';
import { makeWindowedFetcher, monthsReachedBack, type WindowPage } from './windowed';

process.env.TZ = 'UTC';

const range = resolveGitHubRange({}, NOW);

/** Longest run of consecutive unread window indices. */
function longestGap(n: number, read: Set<number>): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < n; i++) {
    run = read.has(i) ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}

test('spreadOrder: bit-reversed permutation, so any prefix is spread out', () => {
  assert.deepEqual(spreadOrder(8), [0, 4, 2, 6, 1, 5, 3, 7]);
  assert.deepEqual(spreadOrder(12), [0, 8, 4, 2, 10, 6, 1, 9, 5, 3, 11, 7]);
  assert.deepEqual(spreadOrder(1), [0]);
  assert.deepEqual(spreadOrder(0), []);
  for (let n = 1; n <= 16; n++) {
    const order = spreadOrder(n);
    assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i), `permutation of ${n}`);
    for (let k = 2; k <= n; k++) {
      const gap = longestGap(n, new Set(order.slice(0, k)));
      assert.ok(gap <= 2 * Math.ceil(n / k), `n=${n} k=${k}: gap ${gap}`);
    }
  }
});

test('periodMonths: calendar months cut to the period; end of day is day-granular', () => {
  const months = periodMonths(range);
  assert.equal(months.length, 13);
  assert.deepEqual(
    months.map((m) => `${m.fromYmd}..${m.toYmd}`).filter((_, i) => i === 0 || i === 1 || i === 12),
    ['2025-12-21..2025-12-31', '2026-01-01..2026-01-31', '2026-12-01..2026-12-20'],
  );
  assert.deepEqual(months.map((m) => m.full), [false, ...Array(11).fill(true), false]);
  assert.equal(months[0].from.toISOString(), '2025-12-21T00:00:00.000Z');
  assert.equal(months[12].to.toISOString(), '2026-12-20T23:59:59.000Z');
  assert.equal(endOfDay(new Date('2026-12-20T00:00:01Z')).toISOString(), endOfDay(new Date('2026-12-20T18:30:00Z')).toISOString());
});

test('sampleWindows: pieces under 15 days merge into their neighbour; under 45 days is one window', () => {
  const ws = sampleWindows(range);
  assert.equal(ws.length, 12, 'Dec 21-31 (11 days) merges into January');
  assert.deepEqual(ws[0].months, [0, 1]);
  assert.equal(ymd(ws[0].from), '2025-12-21');
  assert.equal(ymd(ws[0].to), '2026-01-31');
  assert.deepEqual(ws[11].months, [12], 'Dec 1-20 (20 days) stays');

  const spring = sampleWindows(resolveGitHubRange({ since: new Date(2026, 2, 20), until: new Date(2026, 5, 5, 23, 59, 59) }, NOW));
  assert.deepEqual(spring.map((w) => `${ymd(w.from)}..${ymd(w.to)}`), ['2026-03-20..2026-04-30', '2026-05-01..2026-06-05']);

  const short = sampleWindows(resolveGitHubRange({ since: new Date(2026, 9, 20), until: new Date(2026, 10, 25, 23, 59, 59) }, NOW));
  assert.equal(short.length, 1);
  assert.deepEqual(short[0].months, [0, 1]);

  const rest = groupWindows(ws, 4);
  assert.equal(rest.length, 4);
  assert.deepEqual(rest.flatMap((w) => w.months), Array.from({ length: 13 }, (_, i) => i), 'REST windows cover every month');
});

/** A windowed fetcher over fake windows; `pages(w)` gives the page list for window w. */
function fake(opts: { windows: number; perWindow: number[]; pageSize?: number; total?: (i: number) => number | null; fail?: number[]; maxPages?: number }) {
  const months = periodMonths(range);
  const windows: SampleWindow[] = Array.from({ length: opts.windows }, (_, i) => ({ from: months[i].from, to: months[i].to, months: [i] }));
  const calls: { window: number; cursor: string | null; first: number }[] = [];
  const warnings: string[] = [];
  let committed: string[] = [];
  const f = makeWindowedFetcher<string>({
    id: 'things',
    label: 'things',
    priority: 4,
    windows,
    monthsTotal: opts.windows,
    minWindows: 4,
    maxCalls: 1000,
    maxPagesPerWindow: opts.maxPages ?? 1000,
    pageSize: opts.pageSize ?? 10,
    async fetchPage(w, cursor, first): Promise<WindowPage<string>> {
      const i = windows.indexOf(w);
      calls.push({ window: i, cursor, first });
      if (opts.fail?.includes(i)) throw new GhCallError('http', 'HTTP 502', 502, true);
      const offset = cursor ? Number(cursor) : 0;
      const n = opts.perWindow[i];
      const items = Array.from({ length: Math.max(0, Math.min(first, n - offset)) }, (_, k) => `w${i}-${offset + k}`);
      const hasNext = offset + first < n;
      return { items, total: opts.total ? opts.total(i) : n, hasNext, endCursor: hasNext ? String(offset + first) : null };
    },
    key: (s) => s,
    sortKey: (s) => s,
    commit(items) {
      committed = items;
    },
    warn: (m) => warnings.push(m),
  });
  return { f, calls, warnings, committed: () => committed };
}

async function drain(f: { done: boolean; failed: boolean; step(): Promise<void> }, max = 100): Promise<void> {
  for (let i = 0; i < max && !f.done && !f.failed; i++) await f.step();
}

test('windowed: newest window first, one page in every window before a second in any', async () => {
  const { f, calls } = fake({ windows: 6, perWindow: [25, 25, 25, 25, 25, 25] });
  assert.equal(f.minCalls, 4);
  assert.equal(f.breadthRemaining(), 6);
  await drain(f);
  assert.equal(calls[0].window, 5, 'newest first');
  const firstSecond = calls.findIndex((c) => c.cursor !== null);
  assert.equal(firstSecond, 6, 'six first pages, then second pages');
  assert.deepEqual(new Set(calls.slice(0, 6).map((c) => c.window)).size, 6);
  assert.equal(calls.length, 18);
  const cov = f.coverage();
  assert.deepEqual(cov, { read: 150, total: 150, monthsRead: 6, monthsTotal: 6, complete: true });
  assert.equal(coverageNote(cov, 'pull requests'), undefined, 'complete -> no note');
});

test('windowed: a failed window is isolated with one warning; coverage is partial', async () => {
  const { f, warnings } = fake({ windows: 4, perWindow: [5, 5, 5, 5], fail: [1] });
  await drain(f);
  assert.equal(f.failed, false);
  assert.equal(f.ok, true);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /^things: 2026-01-01\.\.2026-01-31 not read \(HTTP 502\)$/);
  const cov = f.coverage();
  assert.equal(cov.read, 15);
  assert.equal(cov.total, null, 'the failed window reported no total');
  assert.equal(cov.monthsRead, 3);
  assert.equal(cov.complete, false);
  assert.equal(coverageNote(cov, 'pull requests'), 'From the 15 pull requests GitHub returned.');
});

test('windowed: every window failing fails the fetcher', async () => {
  const { f, warnings } = fake({ windows: 2, perWindow: [5, 5], fail: [0, 1] });
  await drain(f);
  assert.equal(f.ok, false);
  assert.equal(f.failed, true);
  assert.equal(warnings.length, 2);
});

test('windowed: page cap leaves coverage partial with a known total', async () => {
  const { f } = fake({ windows: 3, perWindow: [250, 250, 250], pageSize: 100, maxPages: 2 });
  await drain(f);
  const cov = f.coverage();
  assert.deepEqual(cov, { read: 600, total: 750, monthsRead: 3, monthsTotal: 3, complete: false });
  assert.equal(coverageNote(cov, 'commits'), 'From 600 of 750 commits, read in batches from 3 of 3 months.');
});

test('windowed: an unreliable total (incomplete_results) makes the total unknown', async () => {
  const { f } = fake({ windows: 2, perWindow: [3, 3], total: (i) => (i === 0 ? null : 3) });
  await drain(f);
  const cov = f.coverage();
  assert.equal(cov.total, null);
  assert.equal(cov.complete, false);
});

test('coverageNote wording and plurals', () => {
  assert.equal(
    coverageNote({ read: 800, total: 12471, monthsRead: 12, monthsTotal: 12, complete: false }, 'commits'),
    'From 800 of 12,471 commits, read in batches from 12 of 12 months.',
  );
  assert.equal(coverageNote({ read: 800, total: null, monthsRead: 3, monthsTotal: 12, complete: false }, 'commits'), 'From the 800 commits GitHub returned.');
  assert.equal(coverageNote({ read: 1, total: null, monthsRead: 1, monthsTotal: 12, complete: false }, 'commits'), 'From the 1 commit GitHub returned.');
  assert.equal(
    coverageNote({ read: 0, total: 1, monthsRead: 0, monthsTotal: 1, complete: false }, 'pull requests'),
    'From 0 of 1 pull request, read in batches from 0 of 1 month.',
  );
  assert.equal(coverageNote({ read: 5, total: 5, monthsRead: 13, monthsTotal: 13, complete: true }, 'comments'), undefined);
  assert.equal(coverageNote({ read: 3, total: 5, monthsRead: 0, monthsTotal: 0, complete: false }, 'issues'), 'From 3 of 5 issues.', 'no months clause without months');
});

test('monthsReachedBack counts months ending on or after the oldest item read', () => {
  const months = periodMonths(range);
  assert.equal(monthsReachedBack(months, '2026-11-15T00:00:00Z'), 2);
  assert.equal(monthsReachedBack(months, '2025-01-01T00:00:00Z'), 13);
  assert.equal(monthsReachedBack(months, undefined), 0);
});
