import { strict as assert } from 'assert';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { test } from 'node:test';
import { createLogger } from '../../util/logger';
import { LOGIN, makeCtx, NOW } from '../__fixtures__/factories';
import { aggregate } from '../aggregate';
import { aiCoauthor } from '../detectors/text';
import { resolveGitHubRange } from '../range';
import { GhBudgetExhausted, GhCallError, GhRateLimitError } from '../runner/errors';
import { createDiskCache, cacheKey } from '../runner/cache';
import { commitHistoryResponse, createFixtureRunner } from '../runner/fixtureRunner';
import type { GhRunner, GitHubDataset } from '../types';
import { COUNT_BATCH, createCommitHistoryFetcher, HISTORY_BATCH, historyWindows } from './commitHistory';
import { createCommitsFetcher } from './commits';
import type { Fetcher, FetchCtx } from './core';
import { emptyDataset, fetchDataset, runPasses } from './index';

process.env.TZ = 'UTC';

const range = resolveGitHubRange({}, NOW);
const CREDIT = '\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>';

interface ItemOptions { repo?: string; merge?: boolean; fork?: boolean; private?: boolean; landed?: string; message?: string }
let seq = 0;
const item = (date: string, o: ItemOptions = {}) => ({
  sha: String(++seq).padStart(40, '0'),
  html_url: `https://github.com/${o.repo ?? 'acme/api'}/commit/${seq}`,
  merge: !!o.merge,
  commit: { author: { date }, committer: { date: o.landed ?? date }, message: o.message ?? 'Add a thing' },
  repository: { full_name: o.repo ?? 'acme/api', private: !!o.private, fork: !!o.fork },
});
const dayAt = (i: number) => new Date(Date.parse('2025-12-22T10:00:00Z') + (i % 360) * 86_400_000 + (i % 700) * 60_000).toISOString();

type Answer = (op: string, vars: Record<string, unknown>) => unknown;

/** A GraphQL-only runner over commit items; `before` may throw or replace an answer. */
function runnerOver(items: unknown[], before: Answer = () => undefined): { runner: GhRunner; ops: string[] } {
  const ops: string[] = [];
  const base = createFixtureRunner({}, { maxCalls: 1000 });
  const runner: GhRunner = Object.create(base);
  runner.graphql = async <T>(op: string, _q: string, vars: Record<string, unknown>) => {
    if (!base.budget.tryTake()) throw new GhBudgetExhausted();
    ops.push(op);
    const body = (before(op, vars) ?? commitHistoryResponse(op, items, vars)) as { data: T };
    return { data: body.data, warnings: [] };
  };
  return { runner, ops };
}

function ctxFor(runner: GhRunner, r = range): FetchCtx {
  return { runner, login: LOGIN, viewer: LOGIN, range: r, deep: false, logger: createLogger(false), ds: emptyDataset(LOGIN), warnings: [] };
}

async function readAll(items: unknown[], before?: Answer, r = range): Promise<{ ds: GitHubDataset; f: Fetcher; ops: string[]; ctx: FetchCtx; st: { partial: boolean } }> {
  const { runner, ops } = runnerOver(items, before);
  const ctx = ctxFor(runner, r);
  const f = createCommitHistoryFetcher(ctx, { repos: [], since: '', until: '' }, { now: NOW });
  const st = { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: ctx.warnings, steps: 0 };
  await runPasses([f], runner, st, ctx.logger);
  ctx.ds.coverage = { ...ctx.ds.coverage, commits: f.coverage!() };
  return { ds: ctx.ds, f, ops, ctx, st };
}

const shareOf = (ds: GitHubDataset) => aiCoauthor(ds, makeCtx(ds, { from: range.from, to: range.to }));

test('every commit is read once: merges, copies in other repos and other periods are left out', async () => {
  const items = Array.from({ length: 1200 }, (_, i) => item(dayAt(i), { message: i % 4 ? `Step ${i}${CREDIT}` : `Step ${i}` }));
  const merges = Array.from({ length: 50 }, (_, i) => item(dayAt(i), { merge: true, message: `Merge branch${CREDIT}` }));
  // a private fork and a public fork holding the same commits
  const copies = items.slice(0, 300).flatMap((it) => [
    { ...it, repository: { full_name: 'acme/api-private-copy', private: true, fork: true } },
    { ...it, repository: { full_name: `${LOGIN}/api`, private: false, fork: true } },
  ]);
  const rebased = item('2025-11-02T10:00:00Z', { landed: '2026-01-05T10:00:00Z', message: `Older work${CREDIT}` });
  const { ds, f } = await readAll([...items, ...merges, ...copies, rebased]);
  assert.equal(ds.commits!.length, 1200);
  assert.deepEqual(f.coverage!(), { read: 1200, total: 1200, monthsRead: 13, monthsTotal: 13, complete: true });
  assert.ok(ds.commits!.every((c) => c.repo.name === 'acme/api' && !c.repo.isPrivate), 'a copied commit is shown in the public original');
  const share = shareOf(ds)!;
  assert.equal(share.basis, 'exact');
  assert.match(share.summary, /^\*\*900\*\* of your \*\*1,200\*\* commits credit \*\*Claude\*\*/);
  assert.equal(aggregate(ds, makeCtx(ds)).totals.commits, 1200, 'the commit total is the same list');
});

test('history windows cover the period without gaps or overlaps', () => {
  for (const n of [0, 100, 101, 999, 40_000]) {
    const ws = historyWindows('2025-12-21T06:00:00Z', '2026-12-21T05:59:59Z', n);
    assert.equal(ws[0].since, '2025-12-21T06:00:00Z');
    assert.equal(ws[ws.length - 1].until, '2026-12-21T05:59:59Z');
    for (let i = 1; i < ws.length; i++) assert.equal(Date.parse(ws[i].since) - Date.parse(ws[i - 1].until), 1000);
    if (n <= 100) assert.equal(ws.length, 1);
  }
});

test('a dense day pages to its end', async () => {
  const items = Array.from({ length: 950 }, (_, i) => item(new Date(Date.parse('2026-10-05T00:00:00Z') + i * 60_000).toISOString()));
  const { ds, f } = await readAll(items);
  assert.equal(ds.commits!.length, 950);
  assert.equal(f.coverage!().complete, true);
});

test('rate limited halfway: what was read is kept as a sample, and no total is claimed', async () => {
  const items = Array.from({ length: 6000 }, (_, i) => item(dayAt(i), { message: i % 2 ? `Step ${i}${CREDIT}` : `Step ${i}` }));
  let pages = 0;
  const { ds, f, st } = await readAll(items, (op) => {
    if (op === 'CommitHistory' && ++pages > 2) throw new GhRateLimitError('slow down');
    return undefined;
  });
  assert.equal(st.partial, true);
  const cov = f.coverage!();
  assert.equal(cov.complete, false);
  assert.equal(cov.total, null);
  assert.ok(cov.read > 0 && cov.read < 6000);
  assert.ok(cov.monthsRead >= 6, `what was read is spread over the period: ${cov.monthsRead} months`);
  const share = shareOf(ds)!;
  assert.equal(share.basis, 'sample');
  assert.ok(share.footnote);
  assert.equal(aggregate(ds, makeCtx(ds)).totals.commits, null, 'part of the commits is not the total');
});

test('an answer too big to finish is asked for in smaller pieces; a page that never comes makes a sample', async () => {
  const items = Array.from({ length: 2500 }, (_, i) => item(dayAt(i)));
  const big = await readAll(items, (op, v) => {
    if (op === 'CommitHistory' && typeof v.o4 === 'string') throw new GhCallError('http', 'HTTP 502', 502, true);
    return undefined;
  });
  assert.equal(big.ds.commits!.length, 2500);
  assert.equal(big.f.coverage!().complete, true);

  let bad = '';
  const hole = await readAll(items, (op, v) => {
    if (op !== 'CommitHistory') return undefined;
    bad ||= String(v.s0);
    if (Array.from({ length: HISTORY_BATCH }, (_, i) => v[`s${i}`]).includes(bad)) throw new GhCallError('http', 'HTTP 502', 502, true);
    return undefined;
  });
  assert.equal(hole.f.coverage!().complete, false);
  assert.ok(hole.ds.commits!.length > 2000 && hole.ds.commits!.length < 2500);
  assert.equal(hole.ctx.warnings.length, 1);
});

test('pages that do not add up to the count GitHub gave are not called complete', async () => {
  const items = Array.from({ length: 150 }, (_, i) => item(dayAt(i)));
  const { f } = await readAll(items, (op, v) => {
    if (op !== 'CommitCounts') return undefined;
    const body = commitHistoryResponse(op, items, v) as { data: { r0: { defaultBranchRef: { target: { mine: { totalCount: number } } } } } };
    body.data.r0.defaultBranchRef.target.mine.totalCount += 1;
    return body;
  });
  assert.equal(f.coverage!().complete, false);
});

test('many repos: counted in batches, repos not pushed to since the period began are not opened', async () => {
  const items = Array.from({ length: 120 }, (_, i) => item(dayAt(i * 3), { repo: `acme/r${i}` }));
  const old = item('2024-03-01T10:00:00Z', { repo: 'acme/ancient' });
  const seen = new Set<unknown>();
  const { ds, ops } = await readAll([...items, old], (op, v) => {
    if (op === 'CommitCounts') for (let i = 0; i < COUNT_BATCH; i++) if (v[`n${i}`]) seen.add(v[`n${i}`]);
    return undefined;
  });
  assert.equal(ds.commits!.length, 120);
  assert.equal(ops.filter((o) => o === 'CommitCounts').length, 3);
  assert.equal(seen.size, 120);
  assert.ok(!seen.has('ancient'));
});

test('a rate limited run then an ordinary one: the second, cache and all, matches a clean run', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gw-cache-'));
  try {
    const items = Array.from({ length: 4000 }, (_, i) => item(dayAt(i), { message: i % 4 ? `Step ${i}${CREDIT}` : `Step ${i}` }));
    const cache = createDiskCache({ dir });
    /** The real runner's rule: only a finished answer is stored. */
    const cached = (failAfter: number): Answer & { calls: number } => {
      const fn = ((op: string, v: Record<string, unknown>) => {
        fn.calls++;
        if (fn.calls > failAfter) throw new GhRateLimitError('slow down');
        return commitHistoryResponse(op, items, v);
      }) as Answer & { calls: number };
      fn.calls = 0;
      return fn;
    };
    const run = async (answer: Answer) => {
      const { runner } = runnerOver(items);
      runner.graphql = async <T>(op: string, _q: string, v: Record<string, unknown>) => {
        const key = cacheKey([op, v]);
        const hit = await cache.get<{ data: T; warnings: string[] }>(key);
        if (hit) return hit;
        const out = { data: (answer(op, v) as { data: T }).data, warnings: [] };
        await cache.set(key, out);
        return out;
      };
      const ctx = ctxFor(runner);
      const f = createCommitHistoryFetcher(ctx, { repos: [], since: '', until: '' }, { now: NOW });
      await runPasses([f], runner, { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: [], steps: 0 }, ctx.logger);
      ctx.ds.coverage = { ...ctx.ds.coverage, commits: f.coverage!() };
      return ctx.ds;
    };
    const first = await run(cached(4));
    assert.equal(first.coverage.commits.complete, false);
    assert.equal(shareOf(first)?.basis ?? 'sample', 'sample');

    const second = await run(cached(Infinity));
    const clean = (await readAll(items)).ds;
    assert.equal(second.coverage.commits.complete, true);
    assert.deepEqual(second.commits, clean.commits);
    assert.deepEqual(shareOf(second), shareOf(clean));
    assert.match(shareOf(second)!.summary, /\*\*3,000\*\* of your \*\*4,000\*\*/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a finished period also finds commits that landed after it ended', async () => {
  const spring = resolveGitHubRange({ since: new Date(2026, 2, 1), until: new Date(2026, 4, 31, 23, 59, 59) }, NOW);
  const late = item('2026-05-30T10:00:00Z', { landed: '2026-06-20T10:00:00Z' });
  const after = item('2026-06-02T10:00:00Z');
  const { ds } = await readAll([late, after, item('2026-04-01T10:00:00Z')], undefined, spring);
  assert.deepEqual(ds.commits!.map((c) => c.authoredAt), ['2026-05-30T10:00:00Z', '2026-04-01T10:00:00Z']);
});

test('REST fallback: a rate limited commit search leaves a sample, and the share is never exact', async () => {
  const items = Array.from({ length: 300 }, (_, i) => item(dayAt(i), { message: `Step ${i}${CREDIT}` }));
  let searches = 0;
  const base = createFixtureRunner({ commitNodes: items }, { maxCalls: 60 });
  const runner: GhRunner = Object.create(base);
  runner.rest = async (path, params) => {
    if (path === 'search/commits' && ++searches > 2) throw new GhRateLimitError('secondary rate limit');
    return base.rest(path, params);
  };
  const ctx = ctxFor(runner);
  const f = createCommitsFetcher(ctx);
  const st = { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: [] as string[], steps: 0 };
  await runPasses([f], runner, st, ctx.logger);
  ctx.ds.coverage = { ...ctx.ds.coverage, commits: f.coverage() };
  assert.equal(st.partial, true);
  assert.equal(f.coverage().complete, false);
  const share = shareOf(ctx.ds)!;
  assert.equal(share.basis, 'sample');
  assert.ok(share.footnote);
  assert.match(share.summary, /commits on file/);
});

test('GraphQL mode never searches for commits, so the search limit cannot cut them short', async () => {
  const graphql = join(__dirname, '..', '__fixtures__', 'graphql');
  const base = createFixtureRunner(graphql, { maxCalls: 150 });
  const runner: GhRunner = Object.create(base);
  Object.defineProperty(runner, 'lastRateLimit', { get: () => base.lastRateLimit });
  runner.rest = async (path, params) => {
    if (path.startsWith('search/')) throw new GhRateLimitError(`no search for ${path}`);
    return base.rest(path, params);
  };
  const res = await fetchDataset(runner, { login: LOGIN, viewer: LOGIN, range, deep: false, logger: createLogger(false) });
  assert.equal(res.partial, false);
  assert.equal(res.dataset.coverage.commits.complete, true);
});
