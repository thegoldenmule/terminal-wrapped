import { strict as assert } from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import { createLogger } from '../../util/logger';
import { LOGIN, NOW } from '../__fixtures__/factories';
import { resolveGitHubRange } from '../range';
import { createFixtureRunner, type FixtureMap } from '../runner/fixtureRunner';
import { fetchDataset } from './index';

process.env.TZ = 'UTC';

const FIX = join(__dirname, '..', '__fixtures__');
const GQL = join(FIX, 'graphql');
const load = (rel: string) => JSON.parse(readFileSync(join(FIX, rel), 'utf8'));
const logger = createLogger(false);
const range = resolveGitHubRange({}, NOW);
const opts = { login: LOGIN, viewer: LOGIN, range, deep: false, logger };

/** Map-mode fixtures built from the on-disk GraphQL/REST fixtures. */
function fixtureMap(extra: Partial<FixtureMap> = {}): FixtureMap {
  const pages = (op: string, n: number) => Array.from({ length: n }, (_, i) => load(`graphql/${op}.page${i + 1}.json`));
  return {
    graphql: {
      Profile: load('graphql/Profile.page1.json'),
      Repos: (v: Record<string, unknown>) => (v.after === 'cursor:2' ? load('graphql/Repos.page2.json') : undefined),
      Counts: load('graphql/Counts.page1.json'),
      AuthoredPrs: pages('AuthoredPrs', 2),
      ReviewedPrs: pages('ReviewedPrs', 2),
      OpenLists: load('graphql/OpenLists.page1.json'),
      AuthoredIssues: load('graphql/AuthoredIssues.page1.json'),
      MyComments: load('graphql/MyComments.page1.json'),
    },
    rest: {
      user: load('rest/user.json'),
      'search/commits': (_p, n) => load(`rest/searchCommits.${Math.min(n, 4)}.json`),
    },
    ...extra,
  };
}

test('full GraphQL fetch from the fixture directory', async () => {
  const runner = createFixtureRunner(GQL, { maxCalls: 60 });
  runner.budget.tryTake(); // detect call
  const res = await fetchDataset(runner, opts);
  assert.equal(res.source, 'fixtures');
  assert.equal(res.partial, false);
  assert.deepEqual(res.skipped, []);
  const ds = res.dataset;
  assert.equal(ds.repos?.length, 6, 'Profile page 1 + Repos page 2');
  assert.equal(ds.authoredPrs?.length, 16);
  assert.equal(ds.reviewedPrs?.length, 16);
  assert.equal(ds.openAuthoredPrs?.length, 2);
  assert.equal(ds.pendingReviewRequests?.length, 2);
  assert.ok(ds.commits && ds.commits.length > 20);
  assert.equal(ds.issues?.length, 3);
  assert.equal(ds.comments?.length, 5, 'null node from the FORBIDDEN partial error is dropped');
  assert.ok(ds.contributions && ds.contributions.calendar.length > 300);
  assert.ok(res.warnings.some((w) => /SAML/.test(w)), 'partial GraphQL errors become warnings');
  assert.match(res.progress, /profile ✓/);
  assert.match(res.progress, /commits \d+\/[\d,]+ ✓/);
});

test('budget 7: only priority 0-4 fetchers run; the rest are skipped', async () => {
  const runner = createFixtureRunner(fixtureMap(), { maxCalls: 7 });
  runner.budget.tryTake(); // detect (priority 0)
  const res = await fetchDataset(runner, opts);
  assert.equal(runner.callsMade, 6);
  assert.ok(res.dataset.contributions);
  assert.ok(res.dataset.counts);
  assert.ok(res.dataset.reviewedPrs);
  assert.ok(res.dataset.authoredPrs);
  for (const id of ['openLists', 'commits', 'issues', 'comments']) assert.ok(res.skipped.includes(id), `${id} skipped`);
  assert.equal(res.dataset.commits, null);
  assert.equal(res.dataset.comments, null);
});

test('budget 11: greedy pass 1 skips commits (needs 4) but still runs cheaper lower-priority fetchers', async () => {
  const runner = createFixtureRunner(fixtureMap(), { maxCalls: 11 });
  runner.budget.tryTake();
  const res = await fetchDataset(runner, opts);
  assert.ok(res.skipped.includes('commits'));
  assert.ok(res.dataset.issues);
  assert.ok(res.dataset.comments);
  assert.ok(runner.callsMade <= 10);
});

test('rate limit aborts both passes and marks the result partial', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { ReviewedPrs: 'rate-limit' } }), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, true);
  assert.equal(res.dataset.reviewedPrs, null);
  assert.ok(res.dataset.contributions, 'data collected before the limit is kept');
  assert.ok(res.warnings.some((w) => /rate limit/.test(w)));
});

test('a failing fetcher leaves its slot null without breaking others', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { AuthoredIssues: 'error' } }), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.dataset.issues, null);
  assert.ok(res.dataset.authoredPrs);
  assert.equal(res.partial, false);
  assert.ok(res.warnings.some((w) => w.startsWith('issues:')));
});

test('low remaining quota shrinks the budget', async () => {
  const map = fixtureMap();
  const profile = load('graphql/Profile.page1.json');
  profile.data.rateLimit.remaining = 40; // -> budget 8
  map.graphql!.Profile = profile;
  const runner = createFixtureRunner(map, { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(runner.budget.max, 8);
  assert.ok(runner.callsMade <= 8);
  assert.ok(res.warnings.some((w) => /low GitHub API quota/.test(w)));
});

test('GraphQL unavailable -> REST fallback', async () => {
  const searchItem = (over: Record<string, unknown>) => ({
    number: 1,
    title: 'x',
    html_url: 'https://github.com/acme/api/pull/1',
    repository_url: 'https://api.github.com/repos/acme/api',
    user: { login: LOGIN, type: 'User' },
    state: 'closed',
    created_at: '2026-11-01T10:00:00Z',
    closed_at: '2026-11-02T10:00:00Z',
    comments: 0,
    pull_request: { merged_at: '2026-11-02T10:00:00Z' },
    ...over,
  });
  const map: FixtureMap = {
    graphql: {},
    fail: { Profile: 'forbidden' },
    rest: {
      user: load('rest/user.json'),
      'user/repos': [
        { full_name: `${LOGIN}/tool`, html_url: 'https://github.com/octocat/tool', private: false, archived: false, fork: false, pushed_at: '2026-12-01T00:00:00Z', created_at: '2024-01-01T00:00:00Z', stargazers_count: 3, language: 'TypeScript', open_issues_count: 0 },
        { full_name: `${LOGIN}/secret`, html_url: 'https://github.com/octocat/secret', private: true, archived: false, fork: false, pushed_at: '2025-01-01T00:00:00Z', created_at: '2024-01-01T00:00:00Z', stargazers_count: 0, language: 'Go', open_issues_count: 2 },
      ],
      'search/issues': (p) => {
        const q = String(p.q);
        if (p.per_page === 1) return { total_count: 7, items: [] };
        if (q.includes('is:issue')) return { total_count: 1, items: [searchItem({ number: 5, html_url: 'https://github.com/acme/api/issues/5', pull_request: undefined, state: 'closed', state_reason: 'not_planned' })] };
        if (q.includes('reviewed-by')) return { total_count: 1, items: [searchItem({ number: 9, user: { login: 'alice' }, html_url: 'https://github.com/acme/api/pull/9' })] };
        if (q.includes('is:open')) return { total_count: 0, items: [] };
        return { total_count: 2, items: [searchItem({}), searchItem({ number: 2, html_url: 'https://github.com/octocat/secret/pull/2', repository_url: 'https://api.github.com/repos/octocat/secret' })] };
      },
      'search/commits': (_p, n) => load(`rest/searchCommits.${Math.min(n, 4)}.json`),
      'repos/acme/api/pulls/9': { additions: 900, deletions: 340, changed_files: 20, merged_by: { login: 'alice' }, base: { repo: { private: false, language: 'TypeScript' } } },
      'repos/acme/api/pulls/9/reviews': [{ user: { login: LOGIN }, state: 'APPROVED', submitted_at: '2026-11-01T10:00:30Z', body: 'lgtm', html_url: 'https://github.com/acme/api/pull/9#r1' }],
    },
  };
  const runner = createFixtureRunner(map, { maxCalls: 60 });
  const res = await fetchDataset(runner, { ...opts, viewerProfile: { name: 'The Octocat' } });
  assert.equal(res.source, 'fixtures');
  assert.match(res.progress, /^REST fallback:/);
  assert.ok(res.warnings[0].startsWith('GraphQL unavailable'));
  const ds = res.dataset;
  assert.equal(ds.name, 'The Octocat');
  assert.equal(ds.contributions, null, 'no calendar in REST mode');
  assert.equal(ds.counts?.prsOpened, 7);
  assert.equal(ds.repos?.length, 2);
  assert.equal(ds.authoredPrs?.length, 2);
  assert.equal(ds.authoredPrs?.[0].additions, null);
  const secretPr = ds.authoredPrs!.find((p) => p.repo.name === `${LOGIN}/secret`)!;
  assert.equal(secretPr.repo.isPrivate, true, 'visibility resolved from the repos list');
  assert.equal(secretPr.repo.privacyUnknown, undefined);
  const reviewed = ds.reviewedPrs![0];
  assert.equal(reviewed.additions, 900, 'enriched via pulls/{n}');
  assert.equal(reviewed.reviews[0].state, 'APPROVED');
  assert.equal(ds.issues?.[0].stateReason, 'NOT_PLANNED');
  assert.ok(ds.commits && ds.commits.length > 0);
});

test('profile rate limited -> empty partial dataset, no throw', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { Profile: 'rate-limit' } }), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, true);
  assert.equal(res.dataset.contributions, null);
  assert.equal(runner.callsMade, 1);
});
