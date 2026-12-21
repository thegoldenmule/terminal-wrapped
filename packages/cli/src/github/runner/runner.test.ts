import { strict as assert } from 'assert';
import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import { test } from 'node:test';
import { CallBudget } from './budget';
import type { GhCache } from './cache';
import { GhBudgetExhausted, GhCallError, GhRateLimitError, GhUnavailableError } from './errors';
import { createFixtureRunner, pageFromVars, restSlug } from './fixtureRunner';
import { classifyGhResult, createGhRunner, detectGh, type ChildProcessLike, type SpawnFn } from './runner';
import { Semaphore } from './semaphore';

process.env.TZ = 'UTC';

interface FakeCall {
  args: string[];
  stdin: string;
}
type Reply =
  | { error: NodeJS.ErrnoException }
  | { code: number; stdout?: string; stderr?: string }
  | { hang: true };

/** spawnFn that replies from a queue (last reply repeats). */
function fakeSpawn(replies: Reply[]): { spawnFn: SpawnFn; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  let i = 0;
  const spawnFn: SpawnFn = (_cmd, args) => {
    const reply = replies[Math.min(i++, replies.length - 1)];
    const child = new EventEmitter() as ChildProcessLike;
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const stdin = new PassThrough();
    const call: FakeCall = { args, stdin: '' };
    calls.push(call);
    stdin.on('data', (d) => (call.stdin += d.toString()));
    Object.assign(child, { stdout, stderr, stdin, kill: () => true });
    setImmediate(() => {
      if ('error' in reply) {
        child.emit('error', reply.error);
        return;
      }
      if ('hang' in reply) return;
      if (reply.stdout) stdout.write(reply.stdout);
      if (reply.stderr) stderr.write(reply.stderr);
      stdout.end();
      stderr.end();
      setImmediate(() => child.emit('close', reply.code));
    });
    return child;
  };
  return { spawnFn, calls };
}

const enoent = (): NodeJS.ErrnoException => Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' });

test('ENOENT -> GhUnavailableError(not-installed)', async () => {
  const { spawnFn } = fakeSpawn([{ error: enoent() }]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(r.rest('user'), (e: unknown) => e instanceof GhUnavailableError && e.reason === 'not-installed');
  await assert.rejects(r.version(), (e: unknown) => e instanceof GhUnavailableError && e.reason === 'not-installed');
});

test('exit 4 -> not-authenticated; detectGh surfaces it', async () => {
  const { spawnFn } = fakeSpawn([
    { code: 0, stdout: 'gh version 2.89.0 (2026-03-26)\n' },
    { code: 4, stderr: 'To get started with GitHub CLI, please run:  gh auth login\n' },
  ]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(detectGh(r), (e: unknown) => e instanceof GhUnavailableError && e.reason === 'not-authenticated');
});

test('detectGh returns login + version', async () => {
  const { spawnFn, calls } = fakeSpawn([
    { code: 0, stdout: 'gh version 2.89.0 (2026-03-26)\n' },
    { code: 0, stdout: '{"login":"octocat"}' },
  ]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  const id = await detectGh(r);
  assert.equal(id.login, 'octocat');
  assert.equal(id.ghVersion, '2.89.0');
  assert.deepEqual(calls[1].args, ['api', '-X', 'GET', 'user']);
  assert.equal(r.callsMade, 1, 'gh --version is not an API call');
});

test('exit 1 with rate limit body -> GhRateLimitError', async () => {
  const { spawnFn } = fakeSpawn([
    { code: 1, stdout: '{"message":"API rate limit exceeded for user ID 1."}', stderr: 'gh: API rate limit exceeded (HTTP 403)\n' },
  ]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(r.rest('search/issues', { q: 'x' }), GhRateLimitError);
});

test('HTTP 403 without rate limit (GraphQL blocked by policy) -> GhCallError(forbidden)', async () => {
  const { spawnFn } = fakeSpawn([{ code: 1, stdout: '{"message":"GitHub GraphQL is not available"}', stderr: 'gh: GitHub GraphQL is not available (HTTP 403)\n' }]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(r.graphql('Profile', 'query{}', {}), (e: unknown) => e instanceof GhCallError && e.kind === 'forbidden' && !e.retryable);
});

test('partial GraphQL errors -> data + deduped warnings; GraphQL body sent on stdin', async () => {
  const body = {
    data: { user: { login: 'octocat' } },
    errors: [
      { type: 'FORBIDDEN', message: 'Resource protected by organization SAML enforcement.' },
      { type: 'FORBIDDEN', message: 'Resource protected by organization SAML enforcement.' },
    ],
  };
  const { spawnFn, calls } = fakeSpawn([{ code: 1, stdout: JSON.stringify(body), stderr: 'gh: Resource protected by organization SAML enforcement.\n' }]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  const out = await r.graphql<{ user: { login: string } }>('Profile', 'query Profile { viewer { login } }', { login: 'octocat' });
  assert.equal(out.data.user.login, 'octocat');
  assert.deepEqual(out.warnings, ['Resource protected by organization SAML enforcement.']);
  assert.deepEqual(calls[0].args, ['api', 'graphql', '--input', '-']);
  assert.deepEqual(JSON.parse(calls[0].stdin), { query: 'query Profile { viewer { login } }', variables: { login: 'octocat' } });
});

test('GraphQL errors with null data -> GhCallError; RATE_LIMITED -> GhRateLimitError', async () => {
  let { spawnFn } = fakeSpawn([{ code: 1, stdout: '{"data":null,"errors":[{"type":"NOT_FOUND","message":"Could not resolve to a User"}]}' }]);
  let r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(r.graphql('Profile', 'q', {}), (e: unknown) => e instanceof GhCallError && e.kind === 'graphql');
  ({ spawnFn } = fakeSpawn([{ code: 1, stdout: '{"data":null,"errors":[{"type":"RATE_LIMITED","message":"API rate limit exceeded"}]}' }]));
  r = createGhRunner({ maxCalls: 5, spawnFn });
  await assert.rejects(r.graphql('Profile', 'q', {}), GhRateLimitError);
});

test('timeout -> one retry with `first` halved for search ops', async () => {
  const { spawnFn, calls } = fakeSpawn([{ hang: true }, { code: 0, stdout: '{"data":{"search":{"issueCount":1}}}' }]);
  const r = createGhRunner({ maxCalls: 5, spawnFn, graphqlTimeoutMs: 30, retryDelayMs: 1 });
  const out = await r.graphql<{ search: { issueCount: number } }>('AuthoredPrs', 'q', { q: 'x', first: 25, after: null });
  assert.equal(out.data.search.issueCount, 1);
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[0].stdin).variables.first, 25);
  assert.equal(JSON.parse(calls[1].stdin).variables.first, 12);
  assert.equal(r.callsMade, 2);
});

test('timeout twice -> GhCallError(timeout); 502 retried once', async () => {
  let { spawnFn, calls } = fakeSpawn([{ hang: true }]);
  let r = createGhRunner({ maxCalls: 5, spawnFn, restTimeoutMs: 20, retryDelayMs: 1 });
  await assert.rejects(r.rest('user'), (e: unknown) => e instanceof GhCallError && e.kind === 'timeout');
  assert.equal(calls.length, 2);
  ({ spawnFn, calls } = fakeSpawn([{ code: 1, stderr: 'gh: Bad Gateway (HTTP 502)\n' }, { code: 0, stdout: '{"login":"x"}' }]));
  r = createGhRunner({ maxCalls: 5, spawnFn, retryDelayMs: 1 });
  assert.deepEqual(await r.rest('user'), { login: 'x' });
  assert.equal(calls.length, 2);
});

test('REST searches run one at a time and spaced; other calls are not held back', async () => {
  const starts: { path: string; at: number }[] = [];
  const { spawnFn: inner } = fakeSpawn([{ code: 0, stdout: '{"total_count":0,"items":[]}' }]);
  const spawnFn: SpawnFn = (cmd, args, o) => {
    starts.push({ path: args[3], at: Date.now() });
    return inner(cmd, args, o);
  };
  const r = createGhRunner({ maxCalls: 10, spawnFn, searchIntervalMs: 40 });
  await Promise.all([r.rest('search/commits', { q: 'a' }), r.rest('search/commits', { q: 'b' }), r.rest('search/issues', { q: 'c' }), r.rest('user')]);
  const searches = starts.filter((s) => s.path.startsWith('search/')).map((s) => s.at);
  assert.equal(searches.length, 3);
  for (let i = 1; i < searches.length; i++) assert.ok(searches[i] - searches[i - 1] >= 38, `gap ${searches[i] - searches[i - 1]}ms`);
  const user = starts.find((s) => s.path === 'user')!.at;
  assert.ok(user - starts[0].at < 30, 'a non-search call does not wait for the search pacer');
});

test('REST call uses -X GET and -f params', async () => {
  const { spawnFn, calls } = fakeSpawn([{ code: 0, stdout: '{"total_count":3,"items":[]}' }]);
  const r = createGhRunner({ maxCalls: 5, spawnFn });
  await r.rest('search/commits', { q: 'author:me merge:false', per_page: 100, page: 1 });
  assert.deepEqual(calls[0].args, ['api', '-X', 'GET', 'search/commits', '-f', 'q=author:me merge:false', '-f', 'per_page=100', '-f', 'page=1']);
});

test('budget: throws GhBudgetExhausted once used up; cache hits do not count', async () => {
  const { spawnFn, calls } = fakeSpawn([{ code: 0, stdout: '{"ok":1}' }]);
  const store = new Map<string, unknown>();
  const cacheImpl: GhCache = {
    async get<T>(k: string) {
      return store.get(k) as T | undefined;
    },
    async set(k, v) {
      store.set(k, v);
    },
  };
  const r = createGhRunner({ maxCalls: 2, spawnFn, cacheImpl });
  await r.rest('a');
  await r.rest('a'); // cache hit
  assert.equal(r.callsMade, 1);
  assert.equal(r.cacheHits, 1);
  await r.rest('b');
  await assert.rejects(r.rest('c'), GhBudgetExhausted);
  assert.equal(calls.length, 2);
});

/** An in-memory GhCache that lists what it holds. */
function memoryCache(): { cacheImpl: GhCache; store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  const cacheImpl: GhCache = {
    async get<T>(k: string) {
      return store.get(k) as T | undefined;
    },
    async set(k, v) {
      store.set(k, v);
    },
  };
  return { cacheImpl, store };
}

test('cache: an answer GitHub cut short is used but never cached, so the next run asks again', async () => {
  const cut = JSON.stringify({ total_count: 7, incomplete_results: true, items: [] });
  const whole = JSON.stringify({ total_count: 9, incomplete_results: false, items: [] });
  const { spawnFn, calls } = fakeSpawn([{ code: 0, stdout: cut }, { code: 0, stdout: whole }]);
  const { cacheImpl } = memoryCache();
  const r = createGhRunner({ maxCalls: 9, spawnFn, cacheImpl, searchIntervalMs: 0 });
  const ask = () => r.rest<{ total_count: number }>('search/commits', { q: 'x' });
  assert.equal((await ask()).total_count, 7);
  assert.equal((await ask()).total_count, 9);
  assert.equal((await ask()).total_count, 9);
  assert.equal(calls.length, 2, 'only the complete answer came from the cache');

  const partial = (type: string) => JSON.stringify({ data: { a: null, b: { issueCount: 2 } }, errors: [{ type, message: type }] });
  const gql = fakeSpawn([
    { code: 1, stdout: partial('SOMETHING_TIMED_OUT') },
    { code: 1, stdout: partial('SOMETHING_TIMED_OUT') },
    { code: 1, stdout: partial('FORBIDDEN') },
  ]);
  const mem = memoryCache();
  const g = createGhRunner({ maxCalls: 9, spawnFn: gql.spawnFn, cacheImpl: mem.cacheImpl, retryDelayMs: 1 });
  assert.equal((await g.graphql('Counts', 'q', {})).cut, true, 'asked twice, still cut short');
  assert.equal(mem.store.size, 0, 'a timed out field is not cached');
  assert.equal((await g.graphql('Counts', 'q', {})).cut, undefined);
  assert.equal(mem.store.size, 1, 'a protected org answers the same way every time');
});

test('cache: a failed or rate limited call leaves nothing behind', async () => {
  const { spawnFn } = fakeSpawn([{ code: 1, stdout: '{"message":"API rate limit exceeded"}', stderr: 'gh: API rate limit exceeded (HTTP 403)' }, { code: 0, stdout: '{"total_count":4}' }]);
  const { cacheImpl, store } = memoryCache();
  const r = createGhRunner({ maxCalls: 9, spawnFn, cacheImpl, searchIntervalMs: 0 });
  await assert.rejects(r.rest('search/commits', { q: 'x' }), GhRateLimitError);
  assert.equal(store.size, 0);
  assert.deepEqual(await r.rest('search/commits', { q: 'x' }), { total_count: 4 });
});

test('cache: who is signed in is asked every time', async () => {
  const { spawnFn } = fakeSpawn([{ code: 0, stdout: '{"login":"octocat"}' }, { code: 0, stdout: '{"login":"hubot"}' }]);
  const { cacheImpl } = memoryCache();
  const r = createGhRunner({ maxCalls: 9, spawnFn, cacheImpl });
  assert.equal((await r.rest<{ login: string }>('user')).login, 'octocat');
  assert.equal((await r.rest<{ login: string }>('user')).login, 'hubot', 'after gh auth switch');
});

test('CallBudget.shrinkTo never raises and never goes below used', () => {
  const b = new CallBudget(10);
  b.tryTake();
  b.tryTake();
  b.shrinkTo(50);
  assert.equal(b.max, 10);
  b.shrinkTo(1);
  assert.equal(b.max, 2);
  assert.equal(b.tryTake(), false);
});

test('Semaphore caps concurrency', async () => {
  const sem = new Semaphore(2);
  let active = 0;
  let peak = 0;
  await Promise.all(
    Array.from({ length: 6 }, () =>
      sem.run(async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
      }),
    ),
  );
  assert.equal(peak, 2);
});

test('classifyGhResult: non-JSON success is a parse error', () => {
  assert.throws(
    () => classifyGhResult({ code: 0, stdout: 'not json', stderr: '', timedOut: false, overflow: false }, 'rest'),
    (e: unknown) => e instanceof GhCallError && e.kind === 'parse',
  );
});

test('fixture runner: pages by cursor, injected failures, call counting', async () => {
  const r = createFixtureRunner(
    {
      graphql: { Op: [{ data: { n: 1 } }, { data: { n: 2 } }] },
      rest: { 'search/*': (_p, n) => ({ n }) },
      fail: { Bad: 'rate-limit' },
    },
    { maxCalls: 4 },
  );
  assert.equal((await r.graphql<{ n: number }>('Op', '', { after: null })).data.n, 1);
  assert.equal((await r.graphql<{ n: number }>('Op', '', { after: 'cursor:2' })).data.n, 2);
  assert.deepEqual(await r.rest('search/commits'), { n: 1 });
  await assert.rejects(r.graphql('Bad', '', {}), GhRateLimitError);
  await assert.rejects(r.rest('search/commits'), GhBudgetExhausted);
  assert.equal(r.callsMade, 4);
  assert.equal(pageFromVars({ after: 'Y3Vyc29yOjM=:3' }), 3);
  assert.equal(restSlug('search/commits'), 'searchCommits');
  assert.equal(restSlug('/user'), 'user');
});

test('disk cache: 0700 dir, 0600 files, TTL and refresh', async () => {
  const { mkdtempSync, statSync, readdirSync } = await import('fs');
  const { tmpdir } = await import('os');
  const { join } = await import('path');
  const { createDiskCache } = await import('./cache');
  const dir = join(mkdtempSync(join(tmpdir(), 'tw-gh-cache-')), 'gh');
  let now = Date.now();
  const cache = createDiskCache({ dir, now: () => now });
  await cache.set('k', { a: 1 });
  assert.deepEqual(await cache.get('k'), { a: 1 });
  assert.equal(statSync(dir).mode & 0o777, 0o700);
  const file = join(dir, readdirSync(dir)[0]);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  now += 13 * 3600 * 1000;
  assert.equal(await cache.get('k'), undefined, 'expired after 12h');
  assert.equal(await createDiskCache({ dir, refresh: true }).get('k'), undefined);
});

// ---------------------------------------------------------------------------- windowed fetches + 502s

import { createLogger } from '../../util/logger';
import { emptyDataset } from '../fetch';
import { createAuthoredPrsFetcher } from '../fetch/authoredPrs';
import type { FetchCtx } from '../fetch/core';
import { resolveGitHubRange, sampleWindows } from '../range';
import type { GhRunner } from '../types';
import { searchCommitsResponse, searchNodesResponse } from './fixtureRunner';

const RANGE = resolveGitHubRange({}, new Date('2026-12-20T12:00:00Z'));

function prCtx(runner: GhRunner): FetchCtx {
  return { runner, login: 'octocat', viewer: 'octocat', range: RANGE, deep: false, logger: createLogger(false), ds: emptyDataset('octocat'), warnings: [] };
}

const prPage = (count: number, start: number, hasNextPage: boolean) =>
  JSON.stringify({
    data: {
      search: {
        issueCount: 60,
        pageInfo: { hasNextPage, endCursor: hasNextPage ? `c${start + count}` : null },
        nodes: Array.from({ length: count }, (_, i) => ({
          number: start + i + 1,
          url: `https://github.com/acme/api/pull/${start + i + 1}`,
          createdAt: '2026-12-10T10:00:00Z',
          repository: { nameWithOwner: 'acme/api' },
        })),
      },
    },
  });

test('502 on a PR page: the runner halves `first`, the fetcher pages by pageInfo and stays small', async () => {
  const { spawnFn, calls } = fakeSpawn([
    { code: 1, stderr: 'gh: Bad Gateway (HTTP 502)\n' },
    { code: 0, stdout: prPage(15, 0, true) },
    { code: 0, stdout: prPage(15, 15, true) },
    { code: 0, stdout: prPage(15, 30, true) },
    { code: 0, stdout: prPage(15, 45, false) },
  ]);
  const runner = createGhRunner({ maxCalls: 10, spawnFn, retryDelayMs: 1 });
  const ctx = prCtx(runner);
  const lastWindow = sampleWindows(RANGE).slice(-1);
  const f = createAuthoredPrsFetcher(ctx, lastWindow);
  while (!f.done) await f.step();
  const firsts = calls.map((c) => JSON.parse(c.stdin).variables.first);
  assert.deepEqual(firsts, [30, 15, 15, 15, 15]);
  assert.deepEqual(
    calls.map((c) => JSON.parse(c.stdin).variables.after),
    [null, null, 'c15', 'c30', 'c45'],
    'cursor from the returned pageInfo, not an assumed page size',
  );
  assert.equal(f.pageSize, 15);
  assert.equal(ctx.ds.authoredPrs?.length, 60);
  assert.deepEqual(f.coverage(), { read: 60, total: 60, monthsRead: 1, monthsTotal: 13, complete: true });
});

test('a PR page cut short is asked for again, smaller, so no pull request reads as unreviewed by mistake', async () => {
  const whole = JSON.parse(prPage(3, 0, false));
  whole.data.search.issueCount = 3;
  const cut = JSON.parse(JSON.stringify(whole));
  for (const n of cut.data.search.nodes) n.reviews = null;
  for (const n of whole.data.search.nodes) n.reviews = { totalCount: 1, nodes: [{ author: { login: 'bob', __typename: 'User' }, state: 'APPROVED', submittedAt: '2026-12-11T10:00:00Z' }] };
  const short = { code: 1, stdout: JSON.stringify({ ...cut, errors: [{ type: 'RESOURCE_LIMITS_EXCEEDED', message: 'Resource limits for this query exceeded.' }] }) };
  const { spawnFn, calls } = fakeSpawn([short, short, { code: 0, stdout: JSON.stringify(whole) }]);
  const ctx = prCtx(createGhRunner({ maxCalls: 10, spawnFn, retryDelayMs: 1 }));
  const f = createAuthoredPrsFetcher(ctx, sampleWindows(RANGE).slice(-1));
  while (!f.done) await f.step();
  assert.deepEqual(calls.map((c) => JSON.parse(c.stdin).variables.first), [30, 15, 15]);
  assert.ok(ctx.ds.authoredPrs!.every((p) => p.reviews.length === 1));
  assert.equal(f.coverage().complete, true);
});

test('502 on every try: only that window fails, with one warning; rate limits still propagate', async () => {
  const down = { code: 1, stderr: 'gh: Bad Gateway (HTTP 502)\n' };
  let { spawnFn } = fakeSpawn([down, down, { code: 0, stdout: prPage(5, 0, false) }, down]);
  let runner = createGhRunner({ maxCalls: 10, spawnFn, retryDelayMs: 1 });
  let ctx = prCtx(runner);
  const two = sampleWindows(RANGE).slice(-2);
  let f = createAuthoredPrsFetcher(ctx, two);
  while (!f.done) await f.step();
  assert.equal(f.failed, false);
  assert.deepEqual(ctx.warnings, ['authoredPrs: 2026-12-01..2026-12-20 not read (HTTP 502)']);
  assert.equal(ctx.ds.authoredPrs?.length, 5);
  assert.equal(f.coverage().complete, false);
  assert.equal(f.coverage().monthsRead, 1);

  ({ spawnFn } = fakeSpawn([{ code: 1, stdout: '{"errors":[{"type":"RATE_LIMITED","message":"API rate limit exceeded"}]}' }]));
  runner = createGhRunner({ maxCalls: 10, spawnFn, retryDelayMs: 1 });
  ctx = prCtx(runner);
  f = createAuthoredPrsFetcher(ctx, two);
  await assert.rejects(f.step(), GhRateLimitError);
});

test('searchable GraphQL fixtures: filter by created range, newest first, page by first with cursor:<offset>', () => {
  const nodes = [
    { number: 1, createdAt: '2026-03-02T10:00:00Z' },
    { number: 2, createdAt: '2026-03-20T10:00:00Z' },
    { number: 3, createdAt: '2026-03-10T10:00:00Z' },
    { number: 4, createdAt: '2026-04-01T10:00:00Z' },
    {},
  ];
  type R = { data: { search: { issueCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { number: number }[] } } };
  const p1 = searchNodesResponse(nodes, { q: 'is:pr author:x created:2026-03-01..2026-03-31 sort:created-desc', first: 2, after: null }) as R;
  assert.equal(p1.data.search.issueCount, 3);
  assert.deepEqual(p1.data.search.nodes.map((n) => n.number), [2, 3]);
  assert.deepEqual(p1.data.search.pageInfo, { hasNextPage: true, endCursor: 'cursor:2' });
  const p2 = searchNodesResponse(nodes, { q: 'created:2026-03-01..2026-03-31', first: 2, after: 'cursor:2' }) as R;
  assert.deepEqual(p2.data.search.nodes.map((n) => n.number), [1]);
  assert.equal(p2.data.search.pageInfo.hasNextPage, false);
});

test('searchable commit fixtures: author-date range, per_page/page', () => {
  const item = (date: string, message: string) => ({ sha: date, commit: { author: { date }, message } });
  const items = [
    item('2026-03-02T10:00:00-05:00', 'fix the build'),
    item('2026-03-05T10:00:00-05:00', 'Prefix handling'),
    item('2026-03-09T10:00:00-05:00', 'Fix: again'),
    item('2026-04-02T10:00:00-05:00', 'fix later'),
  ];
  type R = { total_count: number; incomplete_results: boolean; items: { sha: string }[] };
  const all = searchCommitsResponse(items, { q: 'author:x author-date:2026-03-01..2026-03-31 merge:false', per_page: 2, page: 1 }) as R;
  assert.equal(all.total_count, 3);
  assert.deepEqual(all.items.map((i) => i.sha), ['2026-03-09T10:00:00-05:00', '2026-03-05T10:00:00-05:00']);
  const page2 = searchCommitsResponse(items, { q: 'author:x author-date:2026-03-01..2026-03-31', per_page: 2, page: 2 }) as R;
  assert.equal(page2.items.length, 1);
});

test('the JSON fixtures are up to date with generate.ts', async () => {
  const { mkdtempSync, readdirSync, readFileSync } = await import('fs');
  const { tmpdir } = await import('os');
  const { join } = await import('path');
  const { generateFixtures } = await import('../__fixtures__/generate');
  const out = mkdtempSync(join(tmpdir(), 'tw-gh-fixtures-'));
  generateFixtures(undefined, out);
  const fix = join(__dirname, '..', '__fixtures__');
  for (const sub of ['graphql', 'rest']) {
    const want = readdirSync(join(out, sub)).sort();
    assert.deepEqual(readdirSync(join(fix, sub)).sort(), want, `${sub}: file list`);
    for (const f of want) {
      assert.equal(readFileSync(join(fix, sub, f), 'utf8'), readFileSync(join(out, sub, f), 'utf8'), `${sub}/${f}: run npx tsx src/github/__fixtures__/generate.ts`);
    }
  }
});
