import { strict as assert } from 'assert';
import { test } from 'node:test';
import type { GhShellSignals } from '../../analytics/models';
import {
  daysAgo,
  LOGIN,
  makeComment,
  makeCommit,
  makeCtx,
  makeDataset,
  makeIssue,
  makePr,
  makeRepo,
  makeRepoRef,
  makeReview,
  plusHours,
  plusMins,
  plusSecs,
} from '../__fixtures__/factories';
import { emptyShellSignals } from '../shellSignals';
import type { GitHubDataset } from '../types';
import { DETECTORS, runDetectors } from './registry';
import { abandonedNewRepos, ghostTowns } from './repos';
import { ghostedIssues, rejectedIssues } from './issues';
import {
  changesRequested,
  cowboyMerge,
  draftForever,
  forcePushes,
  fridayMerges,
  leftToDie,
  mergedRed,
  redPrRate,
  reverted,
  selfRevert,
  stalePrs,
} from './prs';
import { approvedThenReverted, botBabysitter, ignoredReviews, lgtmHuge, rubberStamp } from './reviews';
import { adminMerges, ciBabysitter, terminalApprovals } from './shell';
import { aiCoauthor, commitCrimes, concessions, fixSpiral, lateNight, temper, typos } from './text';

process.env.TZ = 'UTC';

const run = (fn: (ds: GitHubDataset, ctx: ReturnType<typeof makeCtx>) => unknown, over: Partial<GitHubDataset>, ctxOver = {}) => {
  const ds = makeDataset(over);
  return fn(ds, makeCtx(ds, ctxOver)) as ReturnType<typeof rubberStamp>;
};

// ---------------------------------------------------------------- reviews

const T = '2026-11-03T15:00:00Z';
const reviewedPr = (lines: number, secs: number, over: Parameters<typeof makePr>[0] = {}, review = {}) =>
  makePr({
    author: 'alice',
    createdAt: plusHours(T, -3),
    additions: lines,
    deletions: 0,
    reviewRequestedAt: { [LOGIN]: T },
    reviews: [makeReview({ submittedAt: plusSecs(T, secs), body: 'LGTM', ...review })],
    ...over,
  });

test('rubber-stamp: 600 lines approved in 90s flags; same diff after 30 min does not', () => {
  const hit = run(rubberStamp, { reviewedPrs: [reviewedPr(600, 90)] })!;
  assert.equal(hit.id, 'rubber-stamp');
  assert.equal(hit.count, 1);
  assert.equal(hit.severity, 2);
  assert.equal(hit.receipts[0].metric, '600 lines in 90s');
  assert.equal(hit.receipts[0].at, plusSecs(T, 90));
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(600, 30 * 60)] }), null);
});

test('rubber-stamp: severity 3 at 1000+ lines; bots, inline comments, real bodies and small diffs are excluded', () => {
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(1240, 47)] })!.severity, 3);
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(1240, 47, { author: 'dependabot[bot]', authorIsBot: true })] }), null);
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(1240, 47, {}, { inlineComments: 1 })] }), null);
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(1240, 47, {}, { body: 'Checked the migration path and the rollback.' })] }), null);
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(99, 5)] }), null);
});

test('rubber-stamp: anchor uses the latest of request / ready-for-review / reviewed commit, not PR creation', () => {
  // PR created 3h before; request 47s before approval -> flagged
  assert.ok(run(rubberStamp, { reviewedPrs: [reviewedPr(800, 47)] }));
  // no request event: anchor = createdAt (3h) -> 800 lines in 3h = slow
  assert.equal(run(rubberStamp, { reviewedPrs: [reviewedPr(800, 47, { reviewRequestedAt: undefined })] }), null);
  // reviewed commit pushed 20s before the approval
  const pr = reviewedPr(800, 47, { reviewRequestedAt: undefined }, { commitDate: plusSecs(T, 27) });
  assert.ok(run(rubberStamp, { reviewedPrs: [pr] }));
});

test('lgtm-huge: 1000+ lines approved with no comments at any speed; 999 lines / 39 files does not', () => {
  assert.equal(run(lgtmHuge, { reviewedPrs: [reviewedPr(1500, 7200)] })!.count, 1);
  assert.ok(run(lgtmHuge, { reviewedPrs: [reviewedPr(100, 7200, { changedFiles: 40 })] }));
  assert.equal(run(lgtmHuge, { reviewedPrs: [reviewedPr(999, 7200, { changedFiles: 39 })] }), null);
  assert.equal(run(lgtmHuge, { reviewedPrs: [reviewedPr(1500, 7200, {}, { inlineComments: 2 })] }), null);
});

test('approved-then-reverted', () => {
  const rev = [{ url: 'r', title: 'Revert "x"', mergedAt: plusHours(T, 5) }];
  const pr = reviewedPr(10, 600, { state: 'MERGED', mergedAt: plusHours(T, 1), revertedBy: rev });
  assert.equal(run(approvedThenReverted, { reviewedPrs: [pr] })!.count, 1);
  assert.equal(run(approvedThenReverted, { reviewedPrs: [reviewedPr(10, 600, { state: 'MERGED' })] }), null);
  const commented = reviewedPr(10, 600, { state: 'MERGED', revertedBy: rev }, { state: 'COMMENTED' });
  assert.equal(run(approvedThenReverted, { reviewedPrs: [commented] }), null);
});

test('bot-babysitter: >= 10 bot approvals', () => {
  const bots = (n: number) => Array.from({ length: n }, () => reviewedPr(4, 60, { author: 'dependabot[bot]', authorIsBot: true }));
  assert.equal(run(botBabysitter, { reviewedPrs: bots(10) })!.count, 10);
  assert.equal(run(botBabysitter, { reviewedPrs: bots(9) }), null);
});

test('ignored-reviews: waiting >= 7 days plus ignoredClosed', () => {
  const pend = (days: number) => makePr({ author: 'erin', state: 'OPEN', createdAt: daysAgo(days + 1), reviewRequestedAt: { [LOGIN]: daysAgo(days) } });
  const hit = run(ignoredReviews, { pendingReviewRequests: [pend(143), pend(3)] })!;
  assert.equal(hit.count, 1);
  assert.equal(hit.severity, 3);
  assert.equal(hit.receipts[0].metric, 'waiting 143 days');
  assert.equal(run(ignoredReviews, { pendingReviewRequests: [pend(6)] }), null);
  const closedOnly = run(ignoredReviews, {
    pendingReviewRequests: [],
    counts: { prsOpened: 0, prsMerged: 0, prsClosedUnmerged: 0, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed: 20, revertPrs: 0, pendingRequests: 0 },
  })!;
  assert.equal(closedOnly.count, 20);
  assert.equal(closedOnly.severity, 3);
});

// ---------------------------------------------------------------- PRs

const shared = makeRepoRef('acme/api', { owner: 'acme' });
const solo = makeRepoRef(`${LOGIN}/tool`, { owner: LOGIN });

test('cowboy-merge: self-merge without non-self review in a shared repo; solo repos only in summary', () => {
  const cowboy = makePr({ repo: shared, mergedBy: LOGIN, createdAt: daysAgo(10), mergedAt: daysAgo(10) });
  const witnessed = makePr({ repo: shared, mergedBy: LOGIN, reviews: [makeReview({ author: 'bob' })], createdAt: daysAgo(10) });
  const botOnly = makePr({ repo: shared, mergedBy: LOGIN, reviews: [makeReview({ author: 'coderabbit[bot]' })], createdAt: daysAgo(10) });
  const soloPr = makePr({ repo: solo, mergedBy: LOGIN, createdAt: daysAgo(10) });
  const hit = run(cowboyMerge, { authoredPrs: [cowboy, witnessed, botOnly, soloPr] })!;
  assert.equal(hit.count, 2);
  assert.match(hit.summary, /Plus \*\*1\*\* in your own repos/);
  assert.equal(run(cowboyMerge, { authoredPrs: [soloPr, witnessed] }), null);
});

test('merged-red and red-pr-rate', () => {
  const red = (i: number) => makePr({ number: 900 + i, headCheckState: 'FAILURE', createdAt: daysAgo(5 + i) });
  const green = (i: number) => makePr({ number: 950 + i, headCheckState: 'SUCCESS', createdAt: daysAgo(5 + i) });
  assert.equal(run(mergedRed, { authoredPrs: [red(1), green(1)] })!.count, 1);
  assert.equal(run(mergedRed, { authoredPrs: [makePr({ state: 'CLOSED', headCheckState: 'FAILURE' })] }), null);
  const prs = [red(1), red(2), ...Array.from({ length: 8 }, (_, i) => green(i))];
  const rate = run(redPrRate, { authoredPrs: prs })!;
  assert.equal(rate.metric?.value, 20);
  assert.equal(run(redPrRate, { authoredPrs: [red(1), ...Array.from({ length: 8 }, (_, i) => green(i))] }), null, 'n < 10');
  assert.equal(run(redPrRate, { authoredPrs: [red(1), ...Array.from({ length: 9 }, (_, i) => green(i))] }), null, '10% < 15%');
});

test('changes-requested: PRs with >= 2 non-self rounds', () => {
  const cr = (author: string) => makeReview({ author, state: 'CHANGES_REQUESTED' });
  assert.equal(run(changesRequested, { authoredPrs: [makePr({ reviews: [cr('bob'), cr('bob'), cr('carol')] })] })!.metric?.value, 3);
  assert.equal(run(changesRequested, { authoredPrs: [makePr({ reviews: [cr('bob'), cr(LOGIN)] })] }), null);
});

test('reverted: severity 3 within 24h of merge', () => {
  const m = daysAgo(10);
  const fast = makePr({ mergedAt: m, revertedBy: [{ url: 'r', title: 'Revert', mergedAt: plusHours(m, 3) }] });
  const hit = run(reverted, { authoredPrs: [fast] })!;
  assert.equal(hit.severity, 3);
  assert.equal(hit.receipts[0].metric, 'reverted 3h after merge');
  const slow = makePr({ mergedAt: m, revertedBy: [{ url: 'r', title: 'Revert', mergedAt: plusHours(m, 72) }] });
  assert.equal(run(reverted, { authoredPrs: [slow] })!.severity, 1);
  assert.equal(run(reverted, { authoredPrs: [makePr({})] }), null);
});

test('self-revert: revert commits + revert PR count', () => {
  const c = makeCommit('Revert "add cache"\n\nThis reverts commit 1234567abcdef.', { authoredAt: '2026-10-01T10:00:00Z' });
  assert.equal(run(selfRevert, { commits: [c, makeCommit('add cache', { authoredAt: '2026-09-30T10:00:00Z' })] })!.count, 1);
  assert.equal(run(selfRevert, { commits: [makeCommit('Reverting my opinion on tabs', { authoredAt: '2026-10-01T10:00:00Z' })] }), null);
});

test('stale-prs / draft-forever thresholds', () => {
  const open = (days: number, isDraft = false) => makePr({ state: 'OPEN', isDraft, createdAt: daysAgo(days), mergedAt: undefined });
  assert.equal(run(stalePrs, { openAuthoredPrs: [open(412)] })!.severity, 3);
  assert.equal(run(stalePrs, { openAuthoredPrs: [open(100)] })!.severity, 2);
  assert.equal(run(stalePrs, { openAuthoredPrs: [open(29), open(400, true)] }), null);
  assert.equal(run(stalePrs, { openAuthoredPrs: [open(412)] })!.receipts[0].metric, 'open 412 days');
  assert.equal(run(draftForever, { openAuthoredPrs: [open(60, true)] })!.count, 1);
  assert.equal(run(draftForever, { openAuthoredPrs: [open(59, true)] }), null);
});

test('left-to-die: closed unmerged after >= 30 days', () => {
  assert.ok(run(leftToDie, { authoredPrs: [makePr({ state: 'CLOSED', createdAt: daysAgo(100), closedAt: daysAgo(53) })] }));
  assert.equal(run(leftToDie, { authoredPrs: [makePr({ state: 'CLOSED', createdAt: daysAgo(100), closedAt: daysAgo(75) })] }), null);
});

test('force-pushes: PR force pushes + shell pushes >= 10', () => {
  const sh: GhShellSignals = { ...emptyShellSignals(), forcePushes: 4 };
  const hit = run(forcePushes, { authoredPrs: [makePr({ forcePushes: 6 })], shell: sh })!;
  assert.equal(hit.count, 10);
  assert.equal(hit.receipts[0].metric, 'force-pushed 6×');
  assert.equal(hit.receipts[1].source, 'shell');
  assert.equal(run(forcePushes, { authoredPrs: [makePr({ forcePushes: 9 })] }), null);
});

test('friday-merges: Friday >= 16:00 or weekend, at least 3', () => {
  const at = (iso: string) => makePr({ mergedAt: iso, createdAt: plusHours(iso, -1) });
  const fri = ['2026-12-11T16:30:00Z', '2026-12-12T10:00:00Z', '2026-12-13T10:00:00Z'];
  assert.equal(run(fridayMerges, { authoredPrs: fri.map(at) })!.count, 3);
  assert.equal(run(fridayMerges, { authoredPrs: ['2026-12-11T15:59:00Z', '2026-12-12T10:00:00Z', '2026-12-13T10:00:00Z'].map(at) }), null);
});

// ---------------------------------------------------------------- repos

test('ghost-towns: owned, non-fork, non-archived, 180+ days; severity 3 at 365+', () => {
  const hit = run(ghostTowns, {
    repos: [
      makeRepo({ name: `${LOGIN}/old`, pushedAt: daysAgo(611), openIssues: 3, stars: 12 }),
      makeRepo({ name: `${LOGIN}/meh`, pushedAt: daysAgo(181) }),
      makeRepo({ name: `${LOGIN}/dusty`, pushedAt: daysAgo(100) }),
      makeRepo({ name: `${LOGIN}/archived`, pushedAt: daysAgo(900), isArchived: true }),
      makeRepo({ name: `${LOGIN}/fork`, pushedAt: daysAgo(900), isFork: true }),
    ],
  })!;
  assert.equal(hit.count, 2);
  assert.equal(hit.severity, 3);
  assert.equal(hit.receipts[0].metric, 'last push 611 days ago · 3 open issues · ★12');
  assert.equal(hit.receipts[0].at, daysAgo(611));
  assert.match(hit.summary, /gathering dust/);
  assert.equal(run(ghostTowns, { repos: [makeRepo({ pushedAt: daysAgo(179) })] }), null);
});

test('abandoned-new-repos: created in range, active <= 7d, silent >= 60d', () => {
  const r = makeRepo({ createdAt: daysAgo(200), pushedAt: daysAgo(195) });
  assert.ok(run(abandonedNewRepos, { repos: [r] }));
  assert.equal(run(abandonedNewRepos, { repos: [makeRepo({ createdAt: daysAgo(200), pushedAt: daysAgo(150) })] }), null);
  assert.equal(run(abandonedNewRepos, { repos: [makeRepo({ createdAt: daysAgo(100), pushedAt: daysAgo(30) })] }), null);
});

// ---------------------------------------------------------------- text

const at = (i: number) => `2026-10-0${1 + (i % 9)}T12:00:00.000-05:00`;

test('commit-crimes: lazy/desperate/profane subjects; clean history is not flagged', () => {
  const hit = run(commitCrimes, {
    commits: [makeCommit('wip', { at: at(1) }), makeCommit('wip', { at: at(2) }), makeCommit('please work', { at: at(3) }), makeCommit('Add retry logic', { at: at(4) })],
  })!;
  assert.equal(hit.count, 3);
  assert.equal(hit.receipts[0].title, 'please work', 'desperate outranks lazy');
  assert.match(hit.summary, /"\*\*wip\*\*" ×2/);
  const noQuotes = run(commitCrimes, { commits: [makeCommit('wip', { at: at(1) }), makeCommit('wip', { at: at(2) })] }, { quotes: false })!;
  assert.doesNotMatch(noQuotes.summary, /wip/);
  assert.equal(run(commitCrimes, { commits: [makeCommit('Add retry logic', { at: at(1) }), makeCommit('Refactor parser', { at: at(2) })] }), null);
});

test('commit-crimes falls back to shell commit messages when commits are unavailable', () => {
  const hit = run(commitCrimes, { commits: null, shell: { ...emptyShellSignals(), commitMessages: [{ message: 'wip' }, { message: 'asdf' }] } })!;
  assert.equal(hit.receipts[0].source, 'shell');
  assert.equal(hit.receipts[0].label, 'shell history');
});

test('fix-spiral: >= 3 fixes, each <= 60 min apart, same repo', () => {
  const base = '2026-10-05T03:00:00.000Z';
  const repo = makeRepoRef('acme/api');
  const spiral = ['fix build', 'fix build again', 'fix typo', 'try again'].map((m, i) => makeCommit(m, { repo, authoredAt: plusMins(base, i * 13) }));
  const hit = run(fixSpiral, { commits: spiral })!;
  assert.equal(hit.count, 4);
  assert.equal(hit.stat, '4 fixes in 39 min');
  const spread = ['fix a', 'fix b', 'fix c'].map((m, i) => makeCommit(m, { repo, authoredAt: plusMins(base, i * 61) }));
  assert.equal(run(fixSpiral, { commits: spread }), null);
  const broken = ['fix a', 'Add feature', 'fix c', 'fix d'].map((m, i) => makeCommit(m, { repo, authoredAt: plusMins(base, i * 5) }));
  assert.equal(run(fixSpiral, { commits: broken }), null);
});

test('typos: counts known typos in commits/comments/titles; irony bumps severity', () => {
  const hit = run(typos, {
    commits: [makeCommit('fix teh typo in recieve', { at: at(1) })],
    comments: [makeComment('I definately checked', { createdAt: daysAgo(3) })],
  })!;
  assert.equal(hit.count, 3);
  assert.equal(hit.severity, 2, 'base 1 + irony');
  assert.match(hit.receipts[0].metric ?? '', /→/);
  assert.equal(run(typos, { commits: [makeCommit('`teh` in code is fine', { at: at(1) })], comments: [] }), null);
});

test('temper: flags heated text (score >= 3) and masks quotes', () => {
  const hit = run(temper, { comments: [makeComment('WHY IS THIS STILL BROKEN??? wtf, this is garbage', { createdAt: daysAgo(3) }), makeComment('Thanks!', { createdAt: daysAgo(3) })] })!;
  assert.equal(hit.count, 1);
  assert.ok(hit.receipts[0].quote);
  assert.equal(run(temper, { comments: [makeComment('Looks good, one small nit.', { createdAt: daysAgo(3) })] }), null);
});

test('concessions', () => {
  assert.equal(run(concessions, { comments: [makeComment("Good catch, you're right", { createdAt: daysAgo(2) })] })!.count, 1);
  assert.equal(run(concessions, { comments: [makeComment('No, that is intended.', { createdAt: daysAgo(2) })] }), null);
});

test('ai-coauthor: >= 10% of analyzed commits', () => {
  const ai = (i: number) => makeCommit(`Step ${i}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, { at: at(i) });
  const human = (i: number) => makeCommit(`Human step ${i}`, { at: at(i) });
  const hit = run(aiCoauthor, { commits: [ai(1), ...Array.from({ length: 9 }, (_, i) => human(i))] })!;
  assert.equal(hit.metric?.value, 10);
  assert.equal(run(aiCoauthor, { commits: [ai(1), ...Array.from({ length: 10 }, (_, i) => human(i))] }), null);
});

test('late-night: local hour 0-4 from the commit offset', () => {
  const late = makeCommit('Add retry metrics', { authoredAt: '2026-09-12T03:47:00.000-07:00' });
  const day = (i: number) => makeCommit(`day ${i}`, { authoredAt: `2026-09-1${i}T14:00:00.000-07:00` });
  const hit = run(lateNight, { commits: [late, late, ...Array.from({ length: 8 }, (_, i) => day(i))] })!;
  assert.equal(hit.receipts[0].metric, '3:47 AM');
  assert.equal(run(lateNight, { commits: [late, ...Array.from({ length: 30 }, (_, i) => day(i % 9))] }), null);
});

// ---------------------------------------------------------------- issues & shell

test('rejected-issues and ghosted-issues', () => {
  const np = makeIssue({ state: 'CLOSED', stateReason: 'NOT_PLANNED', createdAt: daysAgo(30), closedAt: daysAgo(20) });
  assert.equal(run(rejectedIssues, { issues: [np] })!.count, 1);
  assert.equal(run(rejectedIssues, { issues: [makeIssue({ state: 'CLOSED', stateReason: 'COMPLETED', closedAt: daysAgo(3) })] }), null);
  const ghosted = makeIssue({ createdAt: daysAgo(60), comments: [{ author: 'alice', createdAt: daysAgo(58) }] });
  const answered = makeIssue({ createdAt: daysAgo(60), comments: [{ author: 'alice', createdAt: daysAgo(58) }, { author: LOGIN, createdAt: daysAgo(57) }] });
  const young = makeIssue({ createdAt: daysAgo(10), comments: [{ author: 'alice', createdAt: daysAgo(9) }] });
  assert.equal(run(ghostedIssues, { issues: [ghosted, answered, young] })!.count, 1);
});

test('shell detectors', () => {
  const sh = (o: Partial<GhShellSignals>) => ({ ...emptyShellSignals(), ...o });
  assert.equal(run(adminMerges, { shell: sh({ adminMerges: 1 }) })!.receipts[0].source, 'shell');
  assert.equal(run(adminMerges, { shell: sh({}) }), null);
  assert.equal(run(terminalApprovals, { shell: sh({ terminalApprovals: 5, terminalLgtmApprovals: 5 }) })!.severity, 3);
  assert.equal(run(ciBabysitter, { shell: sh({ ciWatching: 9 }) }), null);
  assert.ok(run(ciBabysitter, { shell: sh({ ciWatching: 10 }) }));
});

// ---------------------------------------------------------------- registry

test('registry: every GitHubShameId has a detector; missing data skips; throws are isolated', () => {
  assert.equal(new Set(DETECTORS.map((d) => d.id)).size, 30);
  const ds = makeDataset({ reviewedPrs: [reviewedPr(1240, 47)] });
  const boom = { id: 'temper' as const, needs: [], tier: 'default' as const, run: () => { throw new Error('boom'); } };
  const res = runDetectors(ds, makeCtx(ds), { detectors: [...DETECTORS.filter((d) => d.id === 'rubber-stamp'), boom] });
  assert.deepEqual(res.items.map((i) => i.id), ['rubber-stamp']);
  assert.deepEqual(res.skipped, ['temper']);
  const empty = runDetectors(makeDataset(), makeCtx(makeDataset()));
  assert.equal(empty.items.length, 0);
  assert.equal(empty.missingData.length, 30);
});

test('receipts for private repos are aliased and stripped under redaction', () => {
  const priv = makeRepoRef(`${LOGIN}/secret`, { owner: LOGIN, isPrivate: true });
  const ds = makeDataset({ openAuthoredPrs: [makePr({ repo: priv, state: 'OPEN', createdAt: daysAgo(400), title: 'Secret plan' })] });
  const hit = stalePrs(ds, makeCtx(ds, { redactPrivate: true }))!;
  assert.equal(hit.receipts[0].label, 'private-repo-1#' + ds.openAuthoredPrs![0].number);
  assert.equal(hit.receipts[0].title, undefined);
  assert.equal(hit.receipts[0].url, undefined);
  assert.equal(hit.receipts[0].metric, 'open 400 days');
});
