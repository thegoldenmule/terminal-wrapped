import { strict as assert } from 'assert';
import { test } from 'node:test';
import { createLogger } from '../../util/logger';
import { LOGIN, makeCommit, makeRepoRef, NOW, plusMins } from '../__fixtures__/factories';
import { longestLoop } from '../fixLoop';
import { resolveGitHubRange } from '../range';
import { createFixtureRunner, type FixtureFailure } from '../runner/fixtureRunner';
import type { FetchCtx } from './core';
import { createFixLoopFetcher, MAX_READS } from './fixLoop';
import { emptyDataset, runPasses } from './index';

process.env.TZ = 'UTC';

/** `n` fixes ten minutes apart, each changing the line the one before wrote. */
async function readLoop(n: number, opts: { maxCalls?: number; fail?: Record<number, FixtureFailure> } = {}) {
  const repo = makeRepoRef('acme/api');
  const commits = Array.from({ length: n }, (_, i) => makeCommit(`fix the retry loop, part ${i}`, { repo, sha: `s${i}`, authoredAt: plusMins('2026-10-05T03:00:00Z', i * 10) }));
  const path = (i: number) => `repos/acme/api/commits/s${i}`;
  const runner = createFixtureRunner(
    {
      rest: Object.fromEntries(commits.map((_, i) => [path(i), { parents: [{}], files: [{ filename: 'src/a.ts', patch: `@@ -1 +1 @@\n-const attempts = ${i};\n+const attempts = ${i + 1};` }] }])),
      fail: Object.fromEntries(Object.entries(opts.fail ?? {}).map(([i, f]) => [path(Number(i)), f])),
    },
    { maxCalls: opts.maxCalls ?? 150 },
  );
  const ctx: FetchCtx = { runner, login: LOGIN, viewer: LOGIN, range: resolveGitHubRange({}, NOW), deep: false, logger: createLogger(false), ds: { ...emptyDataset(LOGIN), commits }, warnings: [] };
  const st = { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: [], steps: 0 };
  await runPasses([createFixLoopFetcher(ctx)], runner, st, ctx.logger);
  return { calls: runner.callsMade, loop: longestLoop(commits, ctx.ds.commitEdits ?? {}).length, edits: ctx.ds.commitEdits, st };
}

test('the diffs of a likely loop are read, once each', async () => {
  const { calls, loop } = await readLoop(6);
  assert.equal(calls, 6);
  assert.equal(loop, 6);
});

test(`never more than ${MAX_READS} calls`, async () => {
  assert.ok((await readLoop(300)).calls <= MAX_READS);
});

test('a commit that cannot be read confirms nothing, and the rest still count', async () => {
  const { loop, st } = await readLoop(8, { fail: { 3: 'error' } });
  assert.equal(loop, 4);
  assert.equal(st.partial, false);
});

test('no budget, no claim', async () => {
  const { calls, loop, edits } = await readLoop(6, { maxCalls: 2 });
  assert.equal(calls, 2);
  assert.equal(loop, 0);
  assert.equal(Object.keys(edits!).length, 2);
  assert.equal((await readLoop(6, { maxCalls: 0 })).edits, null);
});

test('a rate limit stops the reading and marks the run partial', async () => {
  const { st } = await readLoop(6, { fail: { 0: 'rate-limit' } });
  assert.equal(st.partial, true);
});
