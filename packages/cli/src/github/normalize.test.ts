import { strict as assert } from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import type { CommandEvent } from '../history/models';
import { tokenizeCommand } from '../history/models';
import { buildSampleDataset } from './__fixtures__/sampleDataset';
import { LOGIN, NOW } from './__fixtures__/factories';
import {
  enrichPrRest,
  localTimeParts,
  normCommentGql,
  normCommitRest,
  normContributionsGql,
  normIssueGql,
  normIssueRestSearch,
  normMonthlyPrsGql,
  normMonthsGql,
  normPrGql,
  normPrRestSearch,
  normRepoGql,
  redAt,
} from './normalize';
import { periodMonths, resolveGitHubRange } from './range';
import { buildShellSignals, splitSegments } from './shellSignals';

process.env.TZ = 'UTC';

const FIX = join(__dirname, '__fixtures__');
const load = (rel: string) => JSON.parse(readFileSync(join(FIX, rel), 'utf8'));
const sample = buildSampleDataset();

test('normPrGql (authored): core fields, reviews, CI rollup, force pushes, revert xrefs (noise ignored)', () => {
  const nodes = load('graphql/AuthoredPrs.nodes.json')
    .filter((n: { number?: number }) => n.number)
    .map((n: unknown) => normPrGql(n, LOGIN));
  assert.equal(nodes.length, sample.authoredPrs!.length);
  for (const pr of nodes) {
    const exp = sample.authoredPrs!.find((p) => p.url === pr.url)!;
    assert.ok(exp, pr.url);
    assert.equal(pr.state, exp.state);
    assert.equal(pr.additions, exp.additions);
    assert.equal(pr.mergedBy, exp.mergedBy);
    assert.equal(pr.headCheckState, exp.headCheckState);
    assert.equal(pr.reviews.length, exp.reviews.length);
    assert.deepEqual(pr.revertedBy?.map((r) => r.url), exp.revertedBy?.map((r) => r.url));
    assert.equal(pr.repo.owner, exp.repo.owner);
    assert.equal(pr.repo.isPrivate, exp.repo.isPrivate);
  }
  assert.equal(nodes.find((p) => p.number === 140)!.forcePushes, 14);
});

test('force pushes read filteredCount and ignore totalCount', () => {
  const base = { number: 1, url: 'u', createdAt: '2026-01-01T00:00:00Z', repository: { nameWithOwner: 'a/b' } };
  assert.equal(normPrGql({ ...base, forcePushes: { filteredCount: 2, totalCount: 40 } }, LOGIN).forcePushes, 2);
  assert.equal(normPrGql({ ...base, forcePushes: { filteredCount: 0, totalCount: 40 } }, LOGIN).forcePushes, 0);
  assert.equal(normPrGql({ ...base, forcePushes: { totalCount: 40 } }, LOGIN).forcePushes, undefined, 'totalCount alone is not trusted');
  assert.equal(normPrGql(base, LOGIN).forcePushes, undefined);
  const node = load('graphql/AuthoredPrs.nodes.json').find((n: { number?: number }) => n.number === 140);
  assert.ok(node.forcePushes.totalCount > node.forcePushes.filteredCount, 'the fixture carries a misleading totalCount');
});

test('monthly contributions and PR counts from their fixtures match the sample', () => {
  const months = periodMonths(resolveGitHubRange({}, NOW));
  const m = normMonthsGql(load('graphql/MonthlyContributions.page1.json').data.user, months);
  assert.deepEqual(m, sample.months);
  assert.deepEqual(normMonthlyPrsGql(load('graphql/MonthlyPrCounts.page1.json').data, months.length), sample.monthlyPrs);
  const user = load('graphql/MonthlyContributions.page1.json').data.user;
  delete user.m4;
  assert.equal(normMonthsGql(user, months), null, 'a missing month makes the whole list unknown');
  assert.equal(normMonthlyPrsGql({ o0: { issueCount: 1 } }, 1), null);
  assert.equal(normMonthsGql(null, months), null);
});

test('normPrGql (reviewed): myReviews become reviews by login; request timeline -> reviewRequestedAt', () => {
  const node = load('graphql/ReviewedPrs.page1.json').data.search.nodes.find((n: { number?: number }) => n.number === 412);
  const pr = normPrGql(node, LOGIN);
  assert.equal(pr.reviews.length, 1);
  assert.equal(pr.reviews[0].author, LOGIN);
  assert.equal(pr.reviews[0].body, 'LGTM');
  assert.equal(pr.reviewRequestedAt?.[LOGIN], '2026-11-03T15:00:00Z');
  const bot = normPrGql(
    load('graphql/ReviewedPrs.page1.json').data.search.nodes.find((n: { author?: { login: string } }) => n.author?.login === 'dependabot[bot]'),
    LOGIN,
  );
  assert.equal(bot.authorIsBot, true);
});

test('normPrGql keeps the latest review request before the first review', () => {
  const pr = normPrGql(
    {
      number: 1,
      url: 'u',
      state: 'OPEN',
      createdAt: '2026-01-01T00:00:00Z',
      repository: { nameWithOwner: 'a/b' },
      myReviews: { nodes: [{ state: 'APPROVED', submittedAt: '2026-01-05T00:00:00Z', comments: { totalCount: 0 } }] },
      requests: {
        nodes: [
          { __typename: 'ReviewRequestedEvent', createdAt: '2026-01-02T00:00:00Z', requestedReviewer: { login: LOGIN } },
          { __typename: 'ReviewRequestedEvent', createdAt: '2026-01-04T00:00:00Z', requestedReviewer: { login: LOGIN } },
          { __typename: 'ReviewRequestedEvent', createdAt: '2026-01-09T00:00:00Z', requestedReviewer: { login: LOGIN } },
          { __typename: 'ReadyForReviewEvent', createdAt: '2026-01-03T00:00:00Z' },
        ],
      },
    },
    LOGIN,
  );
  assert.equal(pr.reviewRequestedAt?.[LOGIN], '2026-01-04T00:00:00Z');
  assert.equal(pr.readyForReviewAt, '2026-01-03T00:00:00Z');
});

test('normPrGql is defensive against missing fields', () => {
  const pr = normPrGql({}, LOGIN);
  assert.equal(pr.repo.name, 'unknown/unknown');
  assert.equal(pr.additions, null);
  assert.deepEqual(pr.reviews, []);
});

test('contributions + repos from Profile', () => {
  const user = load('graphql/Profile.page1.json').data.user;
  const c = normContributionsGql(user.contributionsCollection)!;
  assert.equal(c.total, sample.contributions!.total);
  assert.equal(c.calendar.length, sample.contributions!.calendar.length);
  assert.equal(c.restricted, sample.contributions!.restricted);
  assert.deepEqual(c.calendar, sample.contributions!.calendar);
  const repo = normRepoGql(user.repositories.nodes[0]);
  assert.equal(repo.name, sample.repos![0].name);
  assert.equal(repo.stars, sample.repos![0].stars);
  assert.equal(normContributionsGql(null), null);
});

test('issues and comments', () => {
  const issues = load('graphql/AuthoredIssues.page1.json').data.search.nodes.map(normIssueGql);
  assert.equal(issues[0].stateReason, 'NOT_PLANNED');
  assert.equal(issues[2].comments.length, 2);
  const comments = load('graphql/MyComments.page1.json').data.user.issueComments.nodes.filter(Boolean).map(normCommentGql);
  assert.equal(comments.length, 5);
  assert.equal(comments[0].isPr, true);
  assert.equal(comments[0].number, 420);
  assert.equal(normCommentGql({ url: 'https://github.com/a/b/issues/33#issuecomment-1', body: 'x' }).number, 33);
});

test('commit local hour/weekday come from the original offset; secrets redacted', () => {
  assert.deepEqual(localTimeParts('2026-10-21T23:10:00.000-05:00'), { hour: 23, weekday: 3 });
  assert.deepEqual(localTimeParts('2026-10-22T04:10:00Z'), { hour: 4, weekday: 4 });
  const tok = 'ghp_' + 'Z'.repeat(36);
  const c = normCommitRest({
    sha: 'abc',
    html_url: 'h',
    commit: { author: { date: '2026-10-21T03:47:00.000-07:00' }, message: `oops leaked ${tok}` },
    repository: { full_name: 'a/b', private: true },
  })!;
  assert.equal(c.localHour, 3);
  assert.equal(c.repo.isPrivate, true);
  assert.ok(!c.message.includes(tok));
  assert.equal(normCommitRest({ sha: 'x' }), null);
});

test('REST search items -> partial PRs/issues with unknown visibility; enrichment fills size/reviews', () => {
  const item = {
    number: 200,
    title: 'docs(specs): archive',
    html_url: 'https://github.com/acme/plat/pull/200',
    repository_url: 'https://api.github.com/repos/acme/plat',
    user: { login: LOGIN, type: 'User' },
    state: 'closed',
    created_at: '2026-12-18T21:07:36Z',
    closed_at: '2026-12-18T21:18:10Z',
    draft: false,
    comments: 0,
    pull_request: { merged_at: '2026-12-18T21:18:10Z' },
  };
  const pr = normPrRestSearch(item);
  assert.equal(pr.state, 'MERGED');
  assert.equal(pr.repo.name, 'acme/plat');
  assert.equal(pr.repo.privacyUnknown, true);
  assert.equal(normPrRestSearch(item, new Map([['acme/plat', false]])).repo.privacyUnknown, undefined);
  const e = enrichPrRest(pr, { additions: 10, deletions: 2, changed_files: 1, merged_by: { login: 'x' }, base: { repo: { private: true } } }, [
    { user: { login: 'bob' }, state: 'APPROVED', submitted_at: '2026-12-18T21:10:00Z', body: '' },
    { user: { login: 'pending' }, state: 'PENDING' },
  ]);
  assert.equal(e.additions, 10);
  assert.equal(e.mergedBy, 'x');
  assert.equal(e.repo.isPrivate, true);
  assert.equal(e.reviews.length, 1);
  const issue = normIssueRestSearch({ ...item, pull_request: undefined, state: 'closed', state_reason: 'not_planned' });
  assert.equal(issue.stateReason, 'NOT_PLANNED');
});

const ev = (command: string, ts?: string): CommandEvent => ({
  command,
  argv: tokenizeCommand(command),
  rawLine: command,
  shell: 'zsh',
  timestamp: ts ? new Date(ts) : undefined,
});

test('shell signals from history', () => {
  const s = buildShellSignals(
    [
      ev('gh pr create --fill'),
      ev('gh pr create'),
      ev('gh pr review 12 --approve -b "lgtm"'),
      ev('gh pr review 13 --approve --body "Careful review: the retry loop is unbounded"'),
      ev('gh pr review 14 -a'),
      ev('gh pr merge 12 --squash --admin'),
      ev('gh run watch && gh run rerun 123'),
      ev('gh pr checks --watch'),
      ev('gh auth login'),
      ev('gh repo create my-thing --public'),
      ev('git push -f origin main'),
      ev('git push --force-with-lease'),
      ev('git push origin +main'),
      ev('git push origin main'),
      ev('git commit --amend --no-edit'),
      ev('git add . && git commit -m "fix teh build"'),
      ev('git commit -am "wip"'),
      ev('GIT_TRACE=1 git -C repo commit --message="please work"'),
      ev('gh pr create', '2020-01-01T00:00:00Z'), // out of range
    ],
    resolveGitHubRange({}, NOW),
  );
  assert.equal(s.terminalApprovals, 3);
  assert.equal(s.terminalLgtmApprovals, 2, 'lgtm body and no body count; a real body does not');
  assert.equal(s.adminMerges, 1);
  assert.equal(s.ciWatching, 3, 'chained commands count separately');
  assert.equal(s.forcePushes, 3);
  assert.deepEqual(s.commitMessages.map((m) => m.message), ['fix teh build', 'wip', 'please work']);
  assert.deepEqual(splitSegments(['a', 'b;', 'c', '|', 'd']), [['a', 'b'], ['c'], ['d']]);
});

test('redAt: the last run of each check started before the merge decides', () => {
  const merged = '2026-05-01T12:00:00Z';
  type Run = [name: string, conclusion: string | null, startedAt: string, completedAt: string | null];
  const commit = (...suites: Run[][]) => ({
    checkSuites: {
      totalCount: suites.length,
      nodes: suites.map((runs) => ({
        checkRuns: { totalCount: runs.length, nodes: runs.map(([name, conclusion, s, c]) => ({ name, conclusion, startedAt: `2026-05-01T${s}Z`, completedAt: c && `2026-05-01T${c}Z` })) },
      })),
    },
  });
  assert.equal(redAt(commit([['test', 'FAILURE', '11:00:00', '11:05:00']]), merged), true);
  assert.equal(redAt(commit([['test', 'FAILURE', '11:58:00', '12:05:00']]), merged), false, 'still running at the merge');
  assert.equal(redAt(commit([['test', 'FAILURE', '12:01:00', '12:05:00']]), merged), false, 'started after it');
  assert.equal(redAt(commit([['test', 'FAILURE', '11:00:00', '11:05:00'], ['test', 'SUCCESS', '11:10:00', '11:15:00']]), merged), false, 'rerun to green in time');
  assert.equal(redAt(commit([['test', 'FAILURE', '11:00:00', '11:05:00'], ['test', 'SUCCESS', '12:10:00', '12:15:00']]), merged), true, 'rerun to green too late');
  assert.equal(redAt(commit([['test', 'SUCCESS', '11:00:00', '11:05:00']], [['test', 'FAILURE', '11:00:00', '11:05:00']]), merged), true, 'the same name in another suite is another check');
  assert.equal(redAt({ status: { contexts: [{ state: 'ERROR', createdAt: '2026-05-01T11:00:00Z' }] } }, merged), true);
  const unread = commit([['test', 'SUCCESS', '11:00:00', '11:05:00']]);
  unread.checkSuites.totalCount = 9;
  assert.equal(redAt(unread, merged), undefined);
});

test('a PR whose checks changed after the merge is marked for a closer look', () => {
  const node = (updatedAt: string, runs = 1, totalCount = 1) => ({
    number: 1,
    state: 'MERGED',
    mergedAt: '2026-05-01T12:00:00Z',
    commits: { nodes: [{ commit: { statusCheckRollup: { state: 'FAILURE' }, checkSuites: { totalCount, nodes: [{ updatedAt, checkRuns: { totalCount: runs } }] } } }] },
  });
  assert.equal(normPrGql(node('2026-05-01T11:00:00Z'), 'octocat').checksMovedAfterMerge, undefined);
  assert.equal(normPrGql(node('2026-05-01T12:30:00Z'), 'octocat').checksMovedAfterMerge, true);
  assert.equal(normPrGql(node('2026-05-01T12:30:00Z', 0), 'octocat').checksMovedAfterMerge, undefined, 'an app that ran nothing');
  assert.equal(normPrGql(node('2026-05-01T11:00:00Z', 1, 40), 'octocat').checksMovedAfterMerge, true, 'unread suites');
});
