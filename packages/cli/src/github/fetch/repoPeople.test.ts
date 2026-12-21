import { strict as assert } from 'assert';
import { test } from 'node:test';
import { createLogger } from '../../util/logger';
import { LOGIN, NOW } from '../__fixtures__/factories';
import { resolveGitHubRange } from '../range';
import { createFixtureRunner } from '../runner/fixtureRunner';
import type { FetchCtx } from './core';
import { emptyDataset, runPasses } from './index';
import { createRepoPeopleFetcher } from './repoPeople';

process.env.TZ = 'UTC';

interface Repo { prs?: { login: string; __typename?: string }[]; prCount?: number; committers?: (string | null)[][] }

async function ask(repos: Record<string, Repo>): Promise<{ people: Record<string, boolean> | null; calls: number }> {
  const names = Object.keys(repos);
  const runner = createFixtureRunner(
    {
      graphql: {
        RepoPeople: (v: Record<string, unknown>) => {
          const data: Record<string, unknown> = {};
          for (let i = 0; v[`o${i}`]; i++) {
            const r = repos[`${v[`o${i}`]}/${v[`n${i}`]}`];
            const pages = r.committers ?? [[]];
            const page = Number(v[`a${i}`] ?? 0);
            data[`r${i}`] = { defaultBranchRef: { target: { history: { pageInfo: { hasNextPage: page + 1 < pages.length, endCursor: String(page + 1) }, nodes: pages[page].map((login) => ({ author: { user: login ? { login } : null } })) } } } };
            data[`p${i}`] = { issueCount: r.prCount ?? r.prs?.length ?? 0, nodes: (r.prs ?? []).map((author) => ({ author })) };
          }
          return { data };
        },
      },
    },
    { maxCalls: 60 },
  );
  const ctx: FetchCtx = { runner, login: LOGIN, viewer: LOGIN, range: resolveGitHubRange({}, NOW), deep: false, logger: createLogger(false), ds: emptyDataset(LOGIN), warnings: [] };
  const f = createRepoPeopleFetcher(ctx, { repos: [], since: '2025-12-21T00:00:00Z', until: '2026-12-20T23:59:59Z' }, names);
  await runPasses([f], runner, { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: [], steps: 0 }, ctx.logger);
  return { people: ctx.ds.repoPeople, calls: runner.callsMade };
}

test('someone else is a person who committed or opened a pull request; you, bots and strangers to GitHub are not', async () => {
  const { people } = await ask({
    'acme/pr': { prs: [{ login: 'alice', __typename: 'User' }] },
    'acme/commit': { committers: [[LOGIN, 'bob']] },
    'acme/last-page': { committers: [[LOGIN], [LOGIN], ['carol']] },
    'acme/bots': { prs: [{ login: 'helper', __typename: 'Bot' }], committers: [[LOGIN.toUpperCase(), 'claude', 'semantic-release-bot', null]] },
    'acme/solo': {},
    'acme/unread': { prs: [{ login: 'helper', __typename: 'Bot' }], prCount: 90 },
  });
  assert.deepEqual(people, { 'acme/pr': true, 'acme/commit': true, 'acme/last-page': true, 'acme/bots': false, 'acme/solo': false });
  assert.ok(!('acme/unread' in people!), 'not settled, so not claimed');
});

test('repos are asked about in batches', async () => {
  const { people, calls } = await ask(Object.fromEntries(Array.from({ length: 23 }, (_, i) => [`acme/r${i}`, {}])));
  assert.equal(Object.keys(people!).length, 23);
  assert.equal(calls, 3);
});
