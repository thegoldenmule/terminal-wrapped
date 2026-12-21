import { strict as assert } from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import { createLogger } from '../../util/logger';
import { LOGIN, makeCtx, NOW } from '../__fixtures__/factories';
import { aggregate } from '../aggregate';
import { periodMonths, qRange, resolveGitHubRange, sampleWindows, ymd } from '../range';
import { GhCallError } from '../runner/errors';
import { createFixtureRunner, searchCommitsResponse, searchNodesResponse, type FixtureMap } from '../runner/fixtureRunner';
import type { GhRunner } from '../types';
import { monthlyContributionVars } from './monthly';
import { profileVars } from './profile';
import { fetchDataset } from './index';

process.env.TZ = 'UTC';

const FIX = join(__dirname, '..', '__fixtures__');
const GQL = join(FIX, 'graphql');
const load = (rel: string) => JSON.parse(readFileSync(join(FIX, rel), 'utf8'));
const logger = createLogger(false);
const range = resolveGitHubRange({}, NOW);
const opts = { login: LOGIN, viewer: LOGIN, range, deep: false, logger };
const windows = sampleWindows(range);

interface Call {
  kind: 'graphql' | 'rest';
  op: string;
  vars: Record<string, unknown>;
}

/** Wrap a runner and record every call (including ones that throw). */
function recording(inner: GhRunner): { runner: GhRunner; calls: Call[] } {
  const calls: Call[] = [];
  const runner: GhRunner = Object.create(inner);
  Object.defineProperties(runner, {
    callsMade: { get: () => inner.callsMade },
    cacheHits: { get: () => inner.cacheHits },
    lastRateLimit: { get: () => inner.lastRateLimit },
  });
  runner.graphql = (op, query, vars) => {
    calls.push({ kind: 'graphql', op, vars });
    return inner.graphql(op, query, vars);
  };
  runner.rest = (path, params) => {
    calls.push({ kind: 'rest', op: path, vars: params ?? {} });
    return inner.rest(path, params);
  };
  return { runner, calls };
}

/** Index of the sampling window a `created:A..B` / `author-date:A..B` query targets. */
function windowOf(q: unknown): number {
  const m = /(?:created|author-date):(\d{4}-\d{2}-\d{2})T[\d:]+Z\.\./.exec(String(q));
  return m ? windows.findIndex((w) => ymd(w.from) === m[1]) : -1;
}

function longestGap(n: number, read: Set<number>): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < n; i++) {
    run = read.has(i) ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best;
}

/** A busy year: `prsPerMonth` authored PRs and `commitsPerMonth` commits in every month. */
function bigAccount(prsPerMonth = 60, commitsPerMonth = 150) {
  const prs: unknown[] = [];
  const commits: unknown[] = [];
  let n = 1;
  for (const m of periodMonths(range)) {
    const days = Math.round((m.to.getTime() - m.from.getTime()) / 86_400_000);
    for (let i = 0; i < prsPerMonth; i++) {
      const createdAt = new Date(m.from.getTime() + ((i % days) + 0.5) * 86_400_000).toISOString();
      prs.push({
        number: n,
        title: `Change ${n}`,
        url: `https://github.com/acme/api/pull/${n++}`,
        state: 'MERGED',
        createdAt,
        mergedAt: createdAt,
        author: { login: LOGIN, __typename: 'User' },
        repository: { nameWithOwner: 'acme/api', isPrivate: false, owner: { login: 'acme' } },
        reviews: { totalCount: 0, nodes: [] },
        forcePushes: { filteredCount: 1, totalCount: 40 },
      });
    }
    for (let i = 0; i < commitsPerMonth; i++) {
      const date = new Date(m.from.getTime() + ((i % days) + 0.25) * 86_400_000).toISOString();
      commits.push({
        sha: `${String(n++).padStart(8, '0')}`.padEnd(40, 'a'),
        html_url: 'https://github.com/acme/api/commit/x',
        commit: { author: { date }, message: i % 10 === 0 ? 'fix the thing' : 'Add a thing' },
        repository: { full_name: 'acme/api', private: false, owner: { login: 'acme' } },
      });
    }
  }
  return { prs, commits };
}

/** Map-mode fixtures built from the on-disk fixtures; optionally a big searchable account. */
function fixtureMap(extra: Partial<FixtureMap> = {}, big = false): FixtureMap {
  const account = big ? bigAccount() : null;
  return {
    graphql: {
      Profile: load('graphql/Profile.page1.json'),
      Repos: (v: Record<string, unknown>) => (v.after === 'cursor:2' ? load('graphql/Repos.page2.json') : undefined),
      Counts: load('graphql/Counts.page1.json'),
      MonthlyContributions: load('graphql/MonthlyContributions.page1.json'),
      MonthlyPrCounts: load('graphql/MonthlyPrCounts.page1.json'),
      ReviewedPrs: [load('graphql/ReviewedPrs.page1.json'), load('graphql/ReviewedPrs.page2.json')],
      OpenLists: load('graphql/OpenLists.page1.json'),
      AuthoredIssues: load('graphql/AuthoredIssues.page1.json'),
      MyComments: load('graphql/MyComments.page1.json'),
    },
    nodes: { AuthoredPrs: account ? account.prs : load('graphql/AuthoredPrs.nodes.json') },
    commitNodes: account ? account.commits : load('rest/searchCommits.nodes.json'),
    months: account ? undefined : load('graphql/months.json'),
    rest: { user: load('rest/user.json') },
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
  assert.equal(ds.reposComplete, true);
  assert.equal(ds.authoredPrs?.length, 16);
  assert.equal(ds.reviewedPrs?.length, 16);
  assert.equal(ds.openAuthoredPrs?.length, 2);
  assert.equal(ds.pendingReviewRequests?.length, 2);
  assert.equal(ds.commits?.length, 30);
  assert.equal(ds.issues?.length, 3);
  assert.equal(ds.comments?.length, 5, 'null node from the FORBIDDEN partial error is dropped');
  assert.ok(ds.contributions && ds.contributions.calendar.length > 300);
  assert.equal(ds.months?.length, 13);
  assert.deepEqual(ds.months?.map((m) => m.full), [false, ...Array(11).fill(true), false]);
  assert.equal(ds.monthlyPrs?.length, 13);
  assert.deepEqual(ds.commitWords, { claude: 640, fix: 148, copilot: 12, revert: 9, wip: 41 });
  assert.equal(ds.authoredPrs!.find((p) => p.number === 140)!.forcePushes, 14, 'filteredCount, not totalCount');
  assert.deepEqual(ds.coverage.prs, { read: 16, total: 16, monthsRead: 13, monthsTotal: 13, complete: true });
  assert.deepEqual(ds.coverage.commits, { read: 30, total: 1028, monthsRead: 13, monthsTotal: 13, complete: false });
  assert.equal(ds.coverage.reviews.complete, true);
  assert.equal(ds.coverage.comments.complete, true);
  assert.ok(res.warnings.some((w) => /SAML/.test(w)), 'partial GraphQL errors become warnings');
  assert.match(res.progress, /profile ✓/);
  assert.match(res.progress, /commits 30\/1,028 ✓/);
});

test('budgets 12, 20, 35 and 60: PRs and commits are spread across the period', async () => {
  const seen: Record<number, { prs: Set<number>; commits: Set<number> }> = {};
  for (const max of [12, 20, 35, 60]) {
    const { runner, calls } = recording(createFixtureRunner(fixtureMap({}, true), { maxCalls: max }));
    runner.budget.tryTake(); // detect
    const res = await fetchDataset(runner, opts);
    assert.ok(runner.callsMade <= max - 1, `${max}: ${runner.callsMade} calls`);
    const prs = new Set(calls.filter((c) => c.op === 'AuthoredPrs').map((c) => windowOf(c.vars.q)));
    const commits = new Set(calls.filter((c) => c.op === 'search/commits' && c.vars.per_page === 100).map((c) => windowOf(c.vars.q)));
    seen[max] = { prs, commits };
    assert.ok(prs.size >= 4, `${max}: at least 4 PR windows`);
    assert.ok(longestGap(windows.length, prs) <= Math.ceil(windows.length / prs.size), `${max}: PR windows ${[...prs]}`);
    assert.ok(prs.has(windows.length - 1), `${max}: the newest month is read`);
    assert.ok([...prs].some((i) => i < windows.length / 2), `${max}: the first half is read`);
    if (commits.size) assert.ok(longestGap(windows.length, commits) <= Math.ceil(windows.length / commits.size), `${max}: commit windows`);
    assert.equal(res.dataset.coverage.prs.monthsRead, [...prs].reduce((s, i) => s + windows[i].months.length, 0));
    assert.equal(res.dataset.coverage.prs.complete, max === 60, `${max}: complete only when every page was read`);
  }
  assert.equal(seen[12].commits.size, 0, 'budget 12: commits do not fit pass 1');
  assert.equal(seen[20].commits.size, 4);
  assert.equal(seen[35].prs.size, 12, 'budget 35: breadth reads every PR window');
  for (const max of [35, 60]) assert.equal(seen[max].commits.size, 12, `${max}: every commit window`);
});

test('budget 60 on a busy year: every month read, ~54 calls, first pages before second pages', async () => {
  const { runner, calls } = recording(createFixtureRunner(fixtureMap({}, true), { maxCalls: 60 }));
  runner.budget.tryTake();
  const res = await fetchDataset(runner, opts);
  const cov = res.dataset.coverage;
  assert.equal(cov.prs.monthsRead, cov.prs.monthsTotal);
  assert.equal(cov.commits.monthsRead, cov.commits.monthsTotal);
  assert.equal(cov.prs.total, 780);
  assert.equal(cov.prs.read, 780, 'two 50-PR pages per month');
  assert.equal(cov.prs.complete, true);
  assert.ok(runner.callsMade <= 59);
  const pr = calls.filter((c) => c.op === 'AuthoredPrs');
  const firstSecond = pr.findIndex((c) => c.vars.after !== null);
  assert.equal(firstSecond, windows.length, 'one page in every window before a second in any');
  assert.ok(pr.every((c) => c.vars.first === 50));
  const commitPages = calls.filter((c) => c.op === 'search/commits' && c.vars.per_page === 100);
  assert.ok(commitPages.length <= 22);
  const firstPage2 = commitPages.findIndex((c) => c.vars.page === 2);
  assert.ok(firstPage2 === -1 || firstPage2 >= windows.length);
  assert.equal(res.dataset.authoredPrs!.reduce((s, p) => s + (p.forcePushes ?? 0), 0), 780, 'one force push each, not 40');
});

test('a window that finally fails is isolated: one warning, the rest is read', async () => {
  const april = windows.findIndex((w) => ymd(w.from) === '2026-04-01');
  const nodes = load('graphql/AuthoredPrs.nodes.json');
  const map = fixtureMap({
    graphql: {
      ...fixtureMap().graphql,
      AuthoredPrs: (v: Record<string, unknown>) => {
        if (windowOf(v.q) === april) throw new GhCallError('http', 'HTTP 502', 502, true);
        return searchNodesResponse(nodes, v);
      },
    },
    nodes: {},
  });
  const runner = createFixtureRunner(map, { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, false);
  assert.deepEqual(res.warnings.filter((w) => w.startsWith('authoredPrs:')), ['authoredPrs: 2026-04-01..2026-04-30 not read (HTTP 502)']);
  assert.ok(res.dataset.authoredPrs && res.dataset.authoredPrs.length > 0);
  assert.equal(res.dataset.coverage.prs.monthsRead, 12);
  assert.equal(res.dataset.coverage.prs.total, null);
  assert.equal(res.dataset.coverage.prs.complete, false);
  assert.ok(!res.skipped.includes('authoredPrs'));
});

test('incomplete_results: the window total and the commit word become unknown', async () => {
  const items = load('rest/searchCommits.nodes.json');
  const map = fixtureMap({
    commitNodes: undefined,
    rest: {
      user: load('rest/user.json'),
      'search/commits': (p) => {
        const body = searchCommitsResponse(items, p) as Record<string, unknown>;
        const q = String(p.q);
        if (q.startsWith('fix ') || windowOf(q) === 3) return { ...body, incomplete_results: true };
        return body;
      },
    },
  });
  const res = await fetchDataset(createFixtureRunner(map, { maxCalls: 60 }), opts);
  assert.equal(res.dataset.coverage.commits.total, null);
  assert.equal(res.dataset.coverage.commits.complete, false);
  assert.equal(res.dataset.coverage.commits.monthsRead, 13);
  assert.ok(res.dataset.commitWords && !('fix' in res.dataset.commitWords));
  assert.equal(typeof res.dataset.commitWords!.claude, 'number');
});

test('rate limit aborts every pass and marks the result partial', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { AuthoredPrs: 'rate-limit' } }), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, true);
  assert.equal(res.dataset.authoredPrs, null);
  assert.ok(res.dataset.contributions, 'data collected before the limit is kept');
  assert.ok(res.warnings.some((w) => /rate limit/.test(w)));
});

test('a REST search rate limit in GraphQL mode stops only the REST searches', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { 'search/commits': 'rate-limit' } }, true), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, true);
  assert.ok(res.warnings.includes('search rate limited: commit results are partial'));
  assert.ok(!res.warnings.includes('rate limited: results are partial'), 'GraphQL work was not aborted');
  assert.equal(res.dataset.commits, null);
  assert.equal(res.dataset.coverage.prs.monthsRead, res.dataset.coverage.prs.monthsTotal, 'every PR month still read');
  assert.ok(res.dataset.reviewedPrs && res.dataset.issues && res.dataset.comments);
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

test('fixtures respect a custom period: commit words, their denominators and every total', async () => {
  const spring = resolveGitHubRange({ since: new Date(2026, 2, 1), until: new Date(2026, 4, 31, 23, 59, 59) }, NOW);
  const res = await fetchDataset(createFixtureRunner(GQL, { maxCalls: 60 }), { ...opts, range: spring });
  const ds = res.dataset;
  const table: { from: string; commits: number; opened: number; merged: number; words: Record<string, number> }[] = load('graphql/months.json');
  const inSpring = table.filter((m) => m.from >= '2026-03-01' && m.from <= '2026-05-31');
  const sum = (f: (m: (typeof inSpring)[number]) => number) => inSpring.reduce((s, m) => s + f(m), 0);
  assert.equal(inSpring.length, 3);
  assert.equal(ds.contributions!.commits, sum((m) => m.commits), 'commit denominator covers Mar-May only');
  assert.equal(ds.coverage.commits.total, sum((m) => m.commits));
  for (const w of ['claude', 'fix', 'copilot', 'revert', 'wip']) assert.equal(ds.commitWords![w as 'fix'], sum((m) => m.words[w] ?? 0), w);
  assert.ok(ds.commitWords!.fix! <= ds.contributions!.commits);
  assert.equal(ds.counts!.prsOpened, sum((m) => m.opened));
  assert.equal(ds.counts!.prsMerged, sum((m) => m.merged));
  assert.deepEqual(ds.months!.map((m) => [m.from, m.commits]), inSpring.map((m) => [m.from, m.commits]));
  assert.deepEqual(ds.monthlyPrs, inSpring.map((m) => ({ opened: m.opened, merged: m.merged })));
  const cal = ds.contributions!.calendar;
  assert.equal(cal[0].date, '2026-03-01');
  assert.equal(cal[cal.length - 1].date, '2026-05-31');
  assert.equal(ds.contributions!.total, cal.reduce((s, d) => s + d.count, 0));
  assert.ok(ds.commits!.every((c) => c.authoredAt.slice(0, 10) >= '2026-03-01' && c.authoredAt.slice(0, 10) <= '2026-05-31'));
});

test('a second fixture run makes the same calls and gives the same dataset', async () => {
  const run = async () => {
    const { runner, calls } = recording(createFixtureRunner(GQL, { maxCalls: 60 }));
    const res = await fetchDataset(runner, opts);
    return { calls: calls.map((c) => JSON.stringify(c)).sort(), ds: JSON.stringify(res.dataset) };
  };
  const a = await run();
  const b = await run();
  assert.deepEqual(b.calls, a.calls);
  assert.equal(b.ds, a.ds);
});

test('cache keys are day-granular: a same-day rerun sends the same variables', () => {
  const morning = resolveGitHubRange({}, new Date('2026-12-20T00:00:05Z'));
  const evening = resolveGitHubRange({}, new Date('2026-12-20T23:40:00Z'));
  const ctx = (r: typeof range) => ({ login: LOGIN, range: r });
  assert.deepEqual(profileVars(ctx(morning)), profileVars(ctx(evening)));
  assert.equal(profileVars(ctx(morning)).to, '2026-12-20T23:59:59Z', 'end of the day');
  assert.deepEqual(monthlyContributionVars(LOGIN, periodMonths(morning)), monthlyContributionVars(LOGIN, periodMonths(evening)));
});

test('contribution windows never share a day, west or east of Greenwich', () => {
  const tz = process.env.TZ;
  try {
    for (const zone of ['America/Chicago', 'Asia/Tokyo', 'UTC']) {
      process.env.TZ = zone;
      const r = resolveGitHubRange({}, new Date('2026-12-20T18:00:00Z'));
      const months = periodMonths(r);
      const vars = monthlyContributionVars(LOGIN, months);
      const days = months.map((_, i) => [vars[`f${i}`].slice(0, 10), vars[`t${i}`].slice(0, 10)]);
      days.forEach(([from, to], i) => {
        // GitHub counts the UTC dates of both ends whole
        assert.deepEqual([from, to], [months[i].fromYmd, months[i].toYmd], `${zone} month ${i}`);
        if (i) assert.ok(from > days[i - 1][1], `${zone}: ${from} is counted once`);
      });
      const profile = profileVars({ login: LOGIN, range: r });
      assert.equal(String(profile.from).slice(0, 10), days[0][0]);
      assert.equal(String(profile.to).slice(0, 10), days[days.length - 1][1]);
    }
    process.env.TZ = 'America/Chicago';
    const local = { from: new Date(2026, 5, 1), to: new Date(2026, 5, 30, 12) };
    assert.equal(qRange(local), '2026-06-01T05:00:00Z..2026-07-01T04:59:59Z', 'searches cover whole local days');
  } finally {
    process.env.TZ = tz;
  }
});

test('a count GitHub did not answer is unknown, not zero, and has no stand-in', async () => {
  const counts = load('graphql/Counts.page1.json');
  counts.data.prsMerged = null;
  counts.data.prsOpened = null;
  const map = fixtureMap({ months: undefined });
  map.graphql!.Counts = { ...counts, errors: [{ type: 'SOMETHING', message: 'timeout' }] };
  const res = await fetchDataset(createFixtureRunner(map, { maxCalls: 60 }), opts);
  assert.ok(res.dataset.counts && !('prsMerged' in res.dataset.counts));
  const { totals } = aggregate(res.dataset, makeCtx(res.dataset));
  assert.equal(totals.prsMerged, null);
  assert.equal(totals.prsOpened, null, 'the contributions count leaves out private repos, so it is no substitute');
  assert.equal(typeof totals.prsClosedUnmerged, 'number');
});

test('GraphQL unavailable -> REST fallback: 4 windows, null months/words, no fake zeros', async () => {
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
    commitNodes: load('rest/searchCommits.nodes.json'),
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
        if (!q.includes('created:2026-10-01T00:00:00Z')) return { total_count: 0, items: [] };
        return { total_count: 2, items: [searchItem({}), searchItem({ number: 2, html_url: 'https://github.com/octocat/secret/pull/2', repository_url: 'https://api.github.com/repos/octocat/secret' })] };
      },
      'repos/acme/api/pulls/9': { additions: 900, deletions: 340, changed_files: 20, merged_by: { login: 'alice' }, base: { repo: { private: false, language: 'TypeScript' } } },
      'repos/acme/api/pulls/9/reviews': [{ user: { login: LOGIN }, state: 'APPROVED', submitted_at: '2026-11-01T10:00:30Z', body: 'lgtm', html_url: 'https://github.com/acme/api/pull/9#r1' }],
    },
  };
  const { runner, calls } = recording(createFixtureRunner(map, { maxCalls: 60 }));
  const res = await fetchDataset(runner, opts);
  assert.equal(res.source, 'fixtures');
  assert.match(res.progress, /^REST fallback:/);
  assert.ok(res.warnings[0].startsWith('GraphQL unavailable'));
  const ds = res.dataset;
  assert.equal(ds.contributions, null, 'no calendar in REST mode');
  assert.equal(ds.months, null);
  assert.equal(ds.monthlyPrs, null);
  assert.equal(ds.commitWords, null);
  assert.deepEqual(ds.counts, { prsOpened: 7, prsMerged: 7, prsClosedUnmerged: 7, prsReviewed: 7, issuesOpened: 7, issuesNotPlanned: 7, ignoredClosed: 7, pendingRequests: 7 });
  const prSearches = calls.filter((c) => c.op === 'search/issues' && /is:pr author:/.test(String(c.vars.q)) && !/is:open/.test(String(c.vars.q)) && c.vars.per_page === 100);
  assert.equal(prSearches.length, 4, 'authored PRs: 4 windows, one page each');
  const commitSearches = calls.filter((c) => c.op === 'search/commits');
  assert.equal(commitSearches.length, 4, 'commits: 4 windows, one page each');
  assert.ok(commitSearches.every((c) => c.vars.per_page === 100 && c.vars.page === 1));
  assert.ok(calls.filter((c) => c.op.startsWith('search/')).length < 30, 'under 30 searches');
  assert.equal(ds.coverage.prs.monthsRead, 13);
  assert.equal(ds.coverage.commits.monthsRead, 13);
  assert.equal(ds.coverage.comments.read, 0);
  assert.equal(ds.reposComplete, true);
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

  const { totals, calendar } = aggregate(ds, makeCtx(ds));
  assert.deepEqual(calendar, []);
  assert.equal(totals.contributions, null);
  assert.equal(totals.commits, null);
  assert.equal(totals.reviewsGiven, null);
  assert.equal(totals.restrictedContributions, null);
  assert.equal(totals.prsOpened, 7);
});

test('REST fallback: counts skipped by budget stay null, not zero', async () => {
  const map: FixtureMap = { graphql: {}, fail: { Profile: 'forbidden' }, rest: { user: load('rest/user.json'), 'user/repos': [], 'search/issues': { total_count: 3, items: [] } } };
  const runner = createFixtureRunner(map, { maxCalls: 6 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.dataset.counts, null);
  const { totals } = aggregate(res.dataset, makeCtx(res.dataset));
  assert.equal(totals.prsOpened, null);
  assert.equal(totals.prsMerged, null);
});

test('profile rate limited -> empty partial dataset, no throw', async () => {
  const runner = createFixtureRunner(fixtureMap({ fail: { Profile: 'rate-limit' } }), { maxCalls: 60 });
  const res = await fetchDataset(runner, opts);
  assert.equal(res.partial, true);
  assert.equal(res.dataset.contributions, null);
  assert.equal(runner.callsMade, 1);
});
