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
