import { strict as assert } from 'assert';
import { test } from 'node:test';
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
import { buildShellSignals, emptyShellSignals } from '../shellSignals';
import { CHARGE_AXIS, PERSONAS } from '../../analytics/persona';
import type { Coverage, GitHubShameId } from '../../analytics/models';
import { chargeTitle, NO_WITNESSES_TITLE, shareCopy } from './shareCopy';
import { countSelfReverts } from './prs';
import type { GhShellSignals, GitHubDataset } from '../types';
import { DETECTORS, runDetectors } from './registry';
import { sharedRepos } from '../merges';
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

test('lgtm-huge and rubber-stamp: inline comments in an earlier review mean it was read', () => {
  const read = reviewedPr(1500, 90);
  read.reviews = [makeReview({ submittedAt: plusSecs(T, 30), state: 'COMMENTED', inlineComments: 6 }), ...read.reviews];
  assert.equal(run(lgtmHuge, { reviewedPrs: [read] }), null);
  assert.equal(run(rubberStamp, { reviewedPrs: [read] }), null);
  assert.equal(run(lgtmHuge, { reviewedPrs: [read, reviewedPr(1500, 90)] })!.count, 1);
});

test('a list cut off at the first page is a sample, not the whole', () => {
  const open = (author: string, days: number) => makePr({ author, state: 'OPEN', createdAt: daysAgo(days) });
  const totalsReported = { openAuthoredPrs: 140, pendingReviewRequests: 120 };
  const stale = run(stalePrs, { openAuthoredPrs: [open(LOGIN, 90)], totalsReported })!;
  assert.equal(stale.basis, 'sample');
  assert.equal(stale.footnote, 'From the oldest 1 of 140 open pull requests.');
  assert.equal(run(stalePrs, { openAuthoredPrs: [open(LOGIN, 90)], totalsReported: { openAuthoredPrs: 1 } })!.basis, 'exact');
  const waiting = { pendingReviewRequests: [open('erin', 90)] };
  assert.equal(run(ignoredReviews, { ...waiting, counts: { ignoredClosed: 4 }, totalsReported })!.basis, 'sample');
  assert.equal(run(ignoredReviews, { ...waiting, counts: { ignoredClosed: 4 } })!.basis, 'exact');
  assert.equal(run(ignoredReviews, { ...waiting, counts: {} })!.basis, 'sample', 'the closed ones are missing');
  const repos = [makeRepo({ pushedAt: daysAgo(300) })];
  assert.equal(run(ghostTowns, { repos, reposComplete: true })!.basis, 'exact');
  const some = run(ghostTowns, { repos, reposComplete: false })!;
  assert.equal(some.basis, 'sample');
  assert.equal(some.footnote, 'From the 1 repo pushed to last.');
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
    counts: { prsOpened: 0, prsMerged: 0, prsClosedUnmerged: 0, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed: 20, pendingRequests: 0 },
  })!;
  assert.equal(closedOnly.count, 20);
  assert.equal(closedOnly.severity, 3);
});

// ---------------------------------------------------------------- PRs

const shared = makeRepoRef('acme/api', { owner: 'acme' });
const solo = makeRepoRef(`${LOGIN}/tool`, { owner: LOGIN });

const selfMerge = (repo = shared, over: Parameters<typeof makePr>[0] = {}) =>
  makePr({ repo, mergedBy: LOGIN, createdAt: daysAgo(10), mergedAt: daysAgo(10), ...over });
/** Evidence that another human works in acme/api: a PR of theirs you reviewed. */
const humanInApi = makePr({ repo: shared, author: 'bob', reviews: [makeReview()] });

test('shared repos need another human in this dataset; ownership and bots prove nothing', () => {
  const ctx = makeCtx(makeDataset());
  const shareOf = (over: Partial<GitHubDataset>) => [...sharedRepos(makeDataset(over), ctx)];
  assert.deepEqual(shareOf({ reviewedPrs: [humanInApi] }), ['acme/api'], 'author of a PR you reviewed');
  assert.deepEqual(shareOf({ authoredPrs: [makePr({ repo: shared, reviews: [makeReview({ author: 'carol' })] })] }), ['acme/api'], 'reviewer');
  assert.deepEqual(shareOf({ issues: [makeIssue({ repo: shared, comments: [{ author: 'dave', createdAt: daysAgo(3) }] })] }), ['acme/api'], 'commenter');
  assert.deepEqual(shareOf({ pendingReviewRequests: [makePr({ repo: shared, author: 'erin', state: 'OPEN' })] }), ['acme/api']);
  assert.deepEqual(shareOf({ authoredPrs: [selfMerge()] }), [], 'an org-owned repo with only you in it');
  assert.deepEqual(shareOf({ reviewedPrs: [makePr({ repo: shared, author: 'dependabot[bot]', authorIsBot: true, reviews: [makeReview({ author: 'renovate[bot]' })] })] }), []);
  assert.deepEqual(shareOf({ issues: [makeIssue({ repo: shared, comments: [{ author: LOGIN.toUpperCase(), createdAt: daysAgo(3) }] })] }), [], 'you, in any case');
});

test('cowboy-merge: 3+ unreviewed self-merges in shared repos; severity tiers at 5 and 25', () => {
  const n = (k: number) => Array.from({ length: k }, () => selfMerge());
  const at3 = run(cowboyMerge, { authoredPrs: n(3), reviewedPrs: [humanInApi] })!;
  assert.equal(at3.title, 'Cowboy Merger');
  assert.equal(at3.count, 3);
  assert.equal(at3.severity, 1);
  assert.equal(at3.stat, '3 unreviewed self-merges');
  assert.equal(run(cowboyMerge, { authoredPrs: n(2), reviewedPrs: [humanInApi] }), null, '2 shared, under 10 total');
  assert.equal(run(cowboyMerge, { authoredPrs: n(4), reviewedPrs: [humanInApi] })!.severity, 1);
  assert.equal(run(cowboyMerge, { authoredPrs: n(5), reviewedPrs: [humanInApi] })!.severity, 2);
  assert.equal(run(cowboyMerge, { authoredPrs: n(24), reviewedPrs: [humanInApi] })!.severity, 2);
  assert.equal(run(cowboyMerge, { authoredPrs: n(25), reviewedPrs: [humanInApi] })!.severity, 3);
  // a human review is a witness; a bot review is not
  const witnessed = selfMerge(shared, { reviews: [makeReview({ author: 'bob' })] });
  const botOnly = selfMerge(shared, { reviews: [makeReview({ author: 'coderabbit[bot]' })] });
  const hit = run(cowboyMerge, { authoredPrs: [...n(2), witnessed, botOnly, selfMerge(solo)], reviewedPrs: [humanInApi] })!;
  assert.equal(hit.count, 4, 'the solo repo counts too');
  assert.match(hit.summary, /\*\*3\*\* in repos where other people work, \*\*1\*\* where we saw nobody else\./);
});

test('cowboy-merge: an app is not a reviewer, whatever its login looks like', () => {
  const byApp = selfMerge(shared, { reviews: [makeReview({ author: 'reviewer-app', state: 'COMMENTED', byBot: true })], reviewCount: 1 });
  const byClaude = selfMerge(shared, { reviews: [makeReview({ author: 'claude', state: 'COMMENTED' })], reviewCount: 1 });
  const own = selfMerge(shared, { reviews: [makeReview({ state: 'COMMENTED' })], reviewCount: 1 });
  const commentOnly = selfMerge(shared, { reviews: [makeReview({ author: 'bob', state: 'COMMENTED' })], reviewCount: 1 });
  const unread = selfMerge(shared, { reviews: [makeReview()], reviewCount: 120 });
  const hit = run(cowboyMerge, { authoredPrs: [byApp, byClaude, own, commentOnly, unread], reviewedPrs: [humanInApi] })!;
  assert.equal(hit.count, 3, 'a comment-only review by a person counts as a review; reviews left unread prove nothing');
  const ctx = makeCtx(makeDataset());
  assert.deepEqual([...sharedRepos(makeDataset({ authoredPrs: [byApp, byClaude, own] }), ctx)], [], 'nor is an app a colleague');
});

test('cowboy-merge: who else is in a repo is asked, not guessed from your own pull requests', () => {
  const quiet = makeRepoRef('acme/quiet', { owner: 'acme' });
  const authoredPrs = [...Array.from({ length: 4 }, () => selfMerge(quiet)), ...Array.from({ length: 3 }, () => selfMerge(solo))];
  const known = run(cowboyMerge, { authoredPrs, coverage: allComplete, repoPeople: { 'acme/quiet': true, [`${LOGIN}/tool`]: false } })!;
  assert.equal(known.count, 7);
  assert.equal(known.basis, 'exact');
  assert.equal(known.footnote, undefined);
  assert.match(known.summary, /\*\*4\*\* in repos where other people work, \*\*3\*\* where nobody else was around to object\./);
  const unsure = run(cowboyMerge, { authoredPrs, coverage: allComplete, repoPeople: { 'acme/quiet': true } })!;
  assert.equal(unsure.count, 7);
  assert.equal(unsure.basis, 'sample');
  assert.match(unsure.summary, /\*\*3\*\* where we saw nobody else\./);
  assert.match(unsure.footnote!, /could not tell .* the split may be off/);
});

test('cowboy-merge: the number is every unreviewed self-merge, and the summary splits it', () => {
  const inShared = Array.from({ length: 30 }, (_, i) => selfMerge(shared, { number: 100 + i, additions: 5 }));
  const inSolo = Array.from({ length: 10 }, (_, i) => selfMerge(solo, { number: 500 + i, additions: 9000 }));
  const over = { reviewedPrs: [humanInApi], coverage: allComplete, repoPeople: { [`${LOGIN}/tool`]: false } };
  const hit = run(cowboyMerge, { ...over, authoredPrs: [...inSolo, ...inShared] })!;
  assert.equal(hit.title, 'Cowboy Merger');
  assert.equal(hit.stat, '40 unreviewed self-merges');
  assert.equal(hit.count, 40);
  assert.equal(hit.basis, 'exact');
  assert.equal(
    hit.summary,
    '**40** pull requests merged by their own author with no review: **30** in repos where other people work, **10** where nobody else was around to object. Approved by you, merged by you, admired by you.',
  );
  assert.match(hit.receipts[0].label, /^acme\/api#/, 'shared repos lead the receipts, however large the solo ones are');

  // in both lists: still one merge each, on either side of the split
  const twice = run(cowboyMerge, { ...over, authoredPrs: [...inShared, ...inSolo], carriedPrs: [...inShared.slice(0, 5), ...inSolo.slice(0, 5)] })!;
  assert.equal(twice.count, 40);
  assert.equal(twice.summary, hit.summary);

  const noSolo = run(cowboyMerge, { ...over, authoredPrs: inShared })!;
  assert.equal(noSolo.count, 30);
  assert.equal(
    noSolo.summary,
    '**30** pull requests merged by their own author with no review, all in repos where other people work. Approved by you, merged by you, admired by you.',
  );
});

test('cowboy-merge: solo merges raise the count, not the severity or the bar for a cowboy', () => {
  const inSolo = (k: number) => Array.from({ length: k }, () => selfMerge(solo));
  const inShared = (k: number) => Array.from({ length: k }, () => selfMerge());
  const four = run(cowboyMerge, { authoredPrs: [...inShared(4), ...inSolo(40)], reviewedPrs: [humanInApi] })!;
  assert.equal(four.count, 44);
  assert.equal(four.severity, 1);
  assert.equal(run(cowboyMerge, { authoredPrs: [...inShared(2), ...inSolo(7)], reviewedPrs: [humanInApi] }), null);
  const mostlySolo = run(cowboyMerge, { authoredPrs: [...inShared(2), ...inSolo(8)], reviewedPrs: [humanInApi] })!;
  assert.equal(mostlySolo.title, 'Self-Service');
  assert.equal(mostlySolo.count, 10);
});

test('offenses about merges count pull requests merged in the period, whenever they were opened', () => {
  const older = (n: number) => selfMerge(shared, { number: 7000 + n, createdAt: daysAgo(400), mergedAt: daysAgo(300) });
  const openedOnly = selfMerge(shared, { createdAt: daysAgo(10), mergedAt: undefined, state: 'OPEN' });
  const carriedPrs = [older(1), older(2), older(3)];
  const base = { authoredPrs: [openedOnly], carriedPrs, reviewedPrs: [humanInApi], coverage: allComplete };
  assert.equal(run(cowboyMerge, base)!.count, 3);
  assert.equal(run(cowboyMerge, { ...base, authoredPrs: carriedPrs })!.count, 3, 'in both lists, counted once');
  const cut = run(cowboyMerge, { ...base, carriedPrsComplete: false })!;
  assert.equal(cut.basis, 'sample');
  assert.match(cut.footnote!, /opened before the period/);
});

test('cowboy-merge: otherwise "Self-Service" from 10 unreviewed self-merges in total, severity 1', () => {
  const n = (k: number) => Array.from({ length: k }, () => selfMerge(solo));
  const hit = run(cowboyMerge, { authoredPrs: n(10) })!;
  assert.equal(hit.title, 'Self-Service');
  assert.equal(hit.count, 10);
  assert.equal(hit.severity, 1);
  assert.equal(hit.summary, '**10** pull requests merged by their own author, with no review. Self-checkout, and not one unexpected item in the bagging area.');
  assert.equal(run(cowboyMerge, { authoredPrs: n(9) }), null);
  assert.equal(run(cowboyMerge, { authoredPrs: n(11) })!.count, 11);
  // org repo, nobody else in the dataset: still no witnesses, not a cowboy
  assert.equal(run(cowboyMerge, { authoredPrs: Array.from({ length: 12 }, () => selfMerge()) })!.title, 'Self-Service');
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

test('merged-red: red when it was merged, not red today', () => {
  const pr = (over: Parameters<typeof makePr>[0]) => makePr({ createdAt: daysAgo(5), mergedAt: daysAgo(4), ...over });
  const before = pr({ headCheckState: 'FAILURE' });
  const failedLater = pr({ headCheckState: 'FAILURE', checksMovedAfterMerge: true, redAtMerge: false });
  const rerunToGreen = pr({ headCheckState: 'SUCCESS', checksMovedAfterMerge: true, redAtMerge: true });
  const hit = run(mergedRed, { authoredPrs: [before, failedLater, rerunToGreen], coverage: allComplete })!;
  assert.equal(hit.count, 2);
  assert.equal(hit.basis, 'exact');
  const unknown = pr({ headCheckState: 'FAILURE', checksMovedAfterMerge: true });
  const sample = run(mergedRed, { authoredPrs: [before, unknown], coverage: allComplete })!;
  assert.equal(sample.count, 1, 'what could not be looked up is not claimed');
  assert.equal(sample.basis, 'sample');
  assert.equal(sample.footnote, '1 merge with checks that finished later could not be looked up.');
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

test('force-pushes: PR data only, minimum 10, tiers 50/150; shell adds a receipt, never to the count', () => {
  const sh: GhShellSignals = { ...emptyShellSignals(), forcePushes: 40 };
  const fp = (n: number) => makePr({ forcePushes: n });
  const hit = run(forcePushes, { authoredPrs: [fp(6), fp(4)], shell: sh })!;
  assert.equal(hit.count, 10);
  assert.equal(hit.severity, 1);
  assert.equal(hit.receipts[0].metric, 'force-pushed 6×');
  assert.equal(hit.receipts[1].source, 'shell');
  assert.equal(hit.receipts[1].metric, 'git push --force ×40, dates unknown');
  assert.equal(hit.receipts[1].at, undefined);
  assert.equal(run(forcePushes, { authoredPrs: [fp(9)], shell: sh }), null, 'shell never makes up the count');
  assert.equal(run(forcePushes, { authoredPrs: [fp(11)] })!.count, 11);
  assert.equal(run(forcePushes, { authoredPrs: [fp(49)] })!.severity, 1);
  assert.equal(run(forcePushes, { authoredPrs: [fp(50)] })!.severity, 2);
  assert.equal(run(forcePushes, { authoredPrs: [fp(149)] })!.severity, 2);
  assert.equal(run(forcePushes, { authoredPrs: [fp(150)] })!.severity, 3);
  assert.equal(run(forcePushes, { authoredPrs: [makePr({}), makePr({})] }), null, 'unknown force pushes are not zero, and not a charge');
  const reg = DETECTORS.find((d) => d.id === 'force-pushes')!;
  assert.deepEqual(reg.needs, ['authoredPrs']);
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
  assert.match(hit.summary, /most repeated one appears \*\*2\*\* times/);
  assert.doesNotMatch(hit.summary, /wip|please work/i, 'the repeated message stays in the receipts');
  assert.equal(hit.metric?.value, 75);
  assert.equal(run(commitCrimes, { commits: [makeCommit('Add retry logic', { at: at(1) }), makeCommit('Refactor parser', { at: at(2) })] }), null);
});

test('commit-crimes falls back to shell commit messages when commits are unavailable', () => {
  const hit = run(commitCrimes, { commits: null, shell: { ...emptyShellSignals(), commitMessages: [{ message: 'wip' }, { message: 'asdf' }] } })!;
  assert.equal(hit.receipts[0].source, 'shell');
  assert.equal(hit.receipts[0].label, 'shell history');
});

/** Fixes `mins` apart, each changing the line the one before it wrote. */
function fixLoopOf(subjects: string[], mins: number, repo = makeRepoRef('acme/payments')) {
  const commits = subjects.map((m, i) => makeCommit(m, { repo, authoredAt: plusMins('2026-10-05T03:00:00.000Z', i * mins) }));
  const commitEdits = Object.fromEntries(commits.map((c, i) => [c.sha, { added: { 'src/a.ts': [`retry(${i + 1})`] }, removed: { 'src/a.ts': [`retry(${i})`] } }]));
  return { commits, commitEdits };
}

test('fix-spiral: the confirmed loop, its subjects oldest first, no repo name', () => {
  const hit = run(fixSpiral, fixLoopOf(['fix build', 'fix build again', 'fix typo', 'try again'], 13))!;
  assert.equal(hit.count, 4);
  assert.equal(hit.metric!.value, 4);
  assert.equal(hit.stat, '4 fixes in 39 min');
  assert.match(hit.summary, /^\*\*4\*\* fixes in \*\*39 min\*\*, in one repo, each one changing lines the fix before it had just written\./);
  assert.doesNotMatch(hit.summary, /acme|payments|spirals/);
  assert.deepEqual(hit.loop!.map((s) => s.title), ['fix build', 'fix build again', 'fix typo', 'try again']);
  assert.equal(hit.loop![1].at, '2026-10-05T03:13:00.000Z');
  assert.deepEqual(hit.receipts.map((r) => r.metric), ['fix 4 of 4', 'fix 3 of 4', 'fix 2 of 4', 'fix 1 of 4']);
});

test('fix-spiral: subjects without diffs are not a loop, from GitHub or from the shell', () => {
  const { commits } = fixLoopOf(['fix build', 'fix build again', 'fix typo', 'try again'], 13);
  assert.equal(run(fixSpiral, { commits }), null);
  assert.equal(run(fixSpiral, { commits: null, shell: { ...emptyShellSignals(), commitMessages: commits.map((c) => ({ message: c.message, at: c.authoredAt })) } }), null);
});

test('fix-spiral: a long loop keeps its first and last six; none under --no-quotes or for a redacted repo', () => {
  const subjects = Array.from({ length: 15 }, (_, i) => `fix ${i + 1}`);
  const hit = run(fixSpiral, fixLoopOf(subjects, 10))!;
  assert.equal(hit.count, 15);
  assert.deepEqual(hit.loop!.map((s) => s.title), [...subjects.slice(0, 6), ...subjects.slice(-6)]);
  assert.ok(!('loop' in run(fixSpiral, fixLoopOf(subjects, 10), { quotes: false })!));
  const secret = fixLoopOf(subjects, 10, makeRepoRef('acme/payments', { isPrivate: true }));
  assert.ok(run(fixSpiral, secret)!.loop);
  assert.ok(!('loop' in run(fixSpiral, secret, { redactPrivate: true })!));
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

// ---------------------------------------------------------------- section 4 changes

const cov = (complete: boolean): Coverage => ({ read: 40, total: complete ? 40 : 400, monthsRead: 12, monthsTotal: 12, complete });
const allComplete = { prs: cov(true), commits: cov(true), reviews: cov(true), comments: cov(true) };

test('basis: exact when the list read is complete, else sample with a coverage footnote', () => {
  const prs = Array.from({ length: 3 }, (_, i) => makePr({ number: 700 + i, headCheckState: 'FAILURE' }));
  const exact = run(mergedRed, { authoredPrs: prs, coverage: allComplete })!;
  assert.equal(exact.basis, 'exact');
  assert.equal(exact.footnote, undefined);
  const sample = run(mergedRed, { authoredPrs: prs, coverage: { ...allComplete, prs: cov(false) } })!;
  assert.equal(sample.basis, 'sample');
  assert.match(sample.footnote ?? '', /40 of 400 pull requests/);
  // open PRs, repos and shell are exact whatever the coverage says
  assert.equal(run(stalePrs, { openAuthoredPrs: [makePr({ state: 'OPEN', createdAt: daysAgo(100) })] })!.basis, 'exact');
  assert.equal(run(ghostTowns, { reposComplete: true, repos: [makeRepo({ pushedAt: daysAgo(300) })] })!.basis, 'exact');
  assert.equal(run(adminMerges, { shell: { ...emptyShellSignals(), adminMerges: 2 } })!.basis, 'exact');
  // several lists: sample if any is incomplete
  const t = { commits: [makeCommit('fix teh thing', { at: at(1) })], comments: [makeComment('definately', { createdAt: daysAgo(3) })] };
  assert.equal(run(typos, { ...t, coverage: allComplete })!.basis, 'exact');
  assert.equal(run(typos, { ...t, coverage: { ...allComplete, comments: cov(false) } })!.basis, 'sample');
});

test('merged-red: severity tiers at 3 and 10', () => {
  const red = (k: number) => Array.from({ length: k }, (_, i) => makePr({ number: 800 + i, headCheckState: 'FAILURE' }));
  assert.equal(run(mergedRed, { authoredPrs: red(1) })!.severity, 1);
  assert.equal(run(mergedRed, { authoredPrs: red(2) })!.severity, 1);
  assert.equal(run(mergedRed, { authoredPrs: red(3) })!.severity, 2);
  assert.equal(run(mergedRed, { authoredPrs: red(9) })!.severity, 2);
  assert.equal(run(mergedRed, { authoredPrs: red(10) })!.severity, 3);
});

test('friday-merges: severity by share of own merges (10% -> 2, 25% -> 3), "by your clock"', () => {
  const fri = (i: number) => makePr({ mergedAt: `2026-12-${String(5 + (i % 2)).padStart(2, '0')}T10:00:00Z`, createdAt: '2026-12-01T10:00:00Z' });
  const tue = () => makePr({ mergedAt: '2026-12-08T10:00:00Z', createdAt: '2026-12-01T10:00:00Z' });
  const mix = (risky: number, plain: number) => [...Array.from({ length: risky }, (_, i) => fri(i)), ...Array.from({ length: plain }, tue)];
  const sev = (risky: number, plain: number) => run(fridayMerges, { authoredPrs: mix(risky, plain) })?.severity ?? null;
  assert.equal(sev(3, 28), 1, '3/31 = 9.7%');
  assert.equal(sev(3, 27), 2, '3/30 = 10%');
  assert.equal(sev(3, 26), 2, '3/29 = 10.3%');
  assert.equal(sev(3, 10), 2, '3/13 = 23%');
  assert.equal(sev(3, 9), 3, '3/12 = 25%');
  assert.equal(sev(3, 8), 3);
  assert.equal(sev(2, 0), null, 'at least 3');
  assert.match(run(fridayMerges, { authoredPrs: mix(3, 9) })!.summary, /by your clock/);
});

test('ignored-reviews: closed requests use the contract line, pluralized', () => {
  const counts = (ignoredClosed: number) => ({ prsOpened: 0, prsMerged: 0, prsClosedUnmerged: 0, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed, pendingRequests: 0 });
  assert.equal(run(ignoredReviews, { pendingReviewRequests: [], counts: counts(4) })!.summary, '**4** PRs were closed without the review they asked you for. Low-maintenance teammates.');
  assert.equal(run(ignoredReviews, { pendingReviewRequests: [], counts: counts(1) })!.summary, '**1** PR was closed without the review it asked you for. Low-maintenance teammates.');
});

test('self-revert: commits and Revert "…" PRs, deduped by title; never says it was your own work', () => {
  const c = makeCommit('Revert "add cache" (#41)\n\nThis reverts commit abc1234def.', { authoredAt: '2026-10-01T10:00:00Z' });
  const pr = makePr({ title: 'Revert "add cache"', createdAt: daysAgo(80) });
  const pr2 = makePr({ title: 'Revert "drop index"', createdAt: daysAgo(70) });
  const hit = run(selfRevert, { commits: [c], authoredPrs: [pr, pr2, makePr({ title: 'Reverting my opinion on tabs' })] })!;
  assert.equal(hit.title, 'Undo, Undo, Undo');
  assert.equal(hit.count, 2, 'the commit and the PR of the same title count once');
  assert.equal(hit.stat, '2 reverts');
  assert.doesNotMatch(hit.summary, /own|yourself|your work/i);
  assert.ok(hit.receipts.every((r) => r.metric === 'revert'));
  assert.equal(run(selfRevert, { commits: [], authoredPrs: [pr] })!.stat, '1 revert');
  assert.equal(run(selfRevert, { commits: [makeCommit('Reverting my opinion on tabs', { authoredAt: '2026-10-01T10:00:00Z' })] }), null);
  assert.deepEqual(DETECTORS.find((d) => d.id === 'self-revert')!.anyOf, ['commits', 'authoredPrs']);
});

test('wrong tally: a revert counts as self only when its quoted title or SHA matches your own PR or commit', () => {
  const mine = makeCommit('add cache', { authoredAt: '2026-09-30T10:00:00Z', sha: 'abc1234def0000000000000000000000000000ff' });
  const bySha = makeCommit('Undo the cache\n\nThis reverts commit abc1234def.', { authoredAt: '2026-10-01T10:00:00Z' });
  const byTitle = makePr({ title: 'Revert "Ship the importer"', createdAt: daysAgo(60) });
  const shipped = makePr({ title: 'Ship the importer (#12)', createdAt: daysAgo(90) });
  const someoneElses = makeCommit('Revert "their change"', { authoredAt: '2026-10-02T10:00:00Z' });
  const ds = makeDataset({ commits: [mine, bySha, someoneElses], authoredPrs: [byTitle, shipped] });
  assert.equal(selfRevert(ds, makeCtx(ds))!.count, 3);
  assert.equal(countSelfReverts(ds, makeCtx(ds)), 2);
});

test('ghost-towns: counts only, no repo named; "at least" when repo pages were left unread', () => {
  const repos = [makeRepo({ name: `${LOGIN}/old-thing`, pushedAt: daysAgo(611), stars: 3 }), makeRepo({ name: `${LOGIN}/meh`, pushedAt: daysAgo(200) })];
  const done = run(ghostTowns, { repos, reposComplete: true })!;
  assert.doesNotMatch(done.summary, /old-thing|meh|octocat/);
  assert.match(done.summary, /^\*\*2\*\* of your repos have had no push/);
  assert.match(run(ghostTowns, { repos, reposComplete: false })!.summary, /^At least \*\*2\*\*/);
});

test('abandoned-new-repos uses the period phrase', () => {
  const repos = [makeRepo({ createdAt: daysAgo(200), pushedAt: daysAgo(195) })];
  assert.match(run(abandonedNewRepos, { repos })!.summary, /created in the last 365 days/);
  const p = { label: '2026', kind: 'year' as const, from: '2026-01-01', to: '2026-12-20', days: 354, clamped: false };
  assert.match(run(abandonedNewRepos, { repos }, { period: p })!.summary, /created in 2026/);
  const c = { label: 'Mar–May 2026', kind: 'custom' as const, from: '2026-03-01', to: '2026-05-31', days: 92, clamped: false };
  const hit = run(abandonedNewRepos, { repos }, { period: c, from: new Date('2026-03-01T00:00:00Z'), to: new Date('2026-12-20T00:00:00Z') });
  assert.match(hit!.summary, /created in this period/);
  assert.doesNotMatch(hit!.summary, /year/);
});

test('commit-crimes drops a 0% metric', () => {
  const many = Array.from({ length: 500 }, (_, i) => makeCommit(`Add feature ${i}`, { at: at(i) }));
  const hit = run(commitCrimes, { commits: [...many, makeCommit('asdf', { at: at(1) }), makeCommit('wip', { at: at(2) })] })!;
  assert.equal(hit.metric, undefined);
  assert.doesNotMatch(hit.summary, /0%/);
});

const claude = (i: number, model = 'Claude Opus 5.5') => makeCommit(`Step ${i}\n\nCo-Authored-By: ${model} <noreply@anthropic.com>`, { at: at(i) });
const plain = (i: number, text = `Human step ${i}`) => makeCommit(text, { at: at(i) });
const list = (n: number, f: (i: number) => ReturnType<typeof makeCommit>) => Array.from({ length: n }, (_, i) => f(i));

test('ai-coauthor: co-author credits over the same commits; every commit read means exact', () => {
  const commits = [...list(4, (i) => claude(i)), ...list(2, (i) => claude(i, 'Claude Haiku 4.5 (1M context)')), ...list(4, (i) => plain(i))];
  const hit = run(aiCoauthor, { commits, coverage: allComplete })!;
  assert.equal(hit.basis, 'exact');
  assert.equal(hit.stat, '60% credit Claude');
  assert.equal(hit.count, 60);
  assert.equal(hit.summary, '**6** of your **10** commits credit **Claude** as a co-author, merge commits not counted. Generous billing for a colleague who skips standup.');
  assert.equal(hit.receipts[0].metric, 'co-authored by Claude');
});

test('ai-coauthor: talking about Claude is not crediting Claude', () => {
  const mentions = list(9, (i) => plain(i, `Update CLAUDE.md, part ${i}\n\nExplains how Claude runs the tests.`));
  assert.equal(run(aiCoauthor, { commits: mentions, coverage: allComplete }), null);
  const namesake = list(9, (i) => plain(i, `Step ${i}\n\nCo-authored-by: Claude Dupont <claude@example.com>\nCo-authored-by: Devin Smith <devin@example.com>`));
  assert.equal(run(aiCoauthor, { commits: namesake, coverage: allComplete }), null, 'people have those names too');
  assert.equal(run(aiCoauthor, { commits: list(9, (i) => plain(i, `Step ${i}\n\nCo-authored-by: Copilot <copilot@users.noreply.github.com>`)), coverage: allComplete })!.stat, '100% credit Copilot');
});

test('ai-coauthor: contributions and search totals never become the denominator; an incomplete list is a sample', () => {
  // The bug: 8 credits over a contributions count of another population read as an exact 80%.
  const contributions = { total: 10, commits: 10, prs: 0, reviews: 0, issues: 0, restricted: 0, reposWithCommits: 1, reposCreated: 0, calendar: [] };
  const commits = [...list(8, (i) => claude(i)), ...list(8, (i) => plain(i))];
  const partial = { ...allComplete, commits: { read: 16, total: null, monthsRead: 3, monthsTotal: 13, complete: false } };
  const hit = run(aiCoauthor, { commits, contributions, coverage: partial })!;
  assert.equal(hit.stat, '50% credit Claude');
  assert.equal(hit.basis, 'sample');
  assert.equal(hit.footnote, 'From the 16 commits GitHub returned.');
  assert.match(hit.summary, /^\*\*8\*\* of the \*\*16\*\* commits on file credit/);
  assert.equal(run(aiCoauthor, { commits: null, contributions, coverage: partial }), null, 'no commits read: no share');
});

test('ai-coauthor: shell launches line from 20 claude launches', () => {
  const commits = [...list(3, (i) => claude(i)), ...list(7, (i) => plain(i))];
  const launches = (n: number, editor?: { name: string; count: number }) => ({ ...emptyShellSignals(), launches: { claude: n, editor } });
  assert.match(run(aiCoauthor, { commits, shell: launches(20, { name: 'code', count: 9 }) })!.summary, /Your shell history has \*\*claude\*\* 20 times and \*\*code\*\* 9 times\./);
  assert.doesNotMatch(run(aiCoauthor, { commits, shell: launches(19, { name: 'code', count: 9 }) })!.summary, /shell history/);
  assert.doesNotMatch(run(aiCoauthor, { commits, shell: launches(50) })!.summary, /shell history/);
  assert.match(run(aiCoauthor, { commits, shell: launches(21, { name: 'nvim', count: 1 }) })!.summary, /\*\*nvim\*\* once/);
});

test('commit messages from shell history are a sample, never exact', () => {
  const shell = { ...emptyShellSignals(), commitMessages: [{ message: 'wip' }, { message: 'asdf' }, { message: 'Add retries' }] };
  const hit = run(commitCrimes, { commits: null, shell, coverage: allComplete })!;
  assert.equal(hit.basis, 'sample');
  assert.match(hit.footnote!, /shell history/);
});

test('shell detectors say "in your shell history" and carry no dates', () => {
  const sh = { ...emptyShellSignals(), adminMerges: 3, terminalApprovals: 4, terminalLgtmApprovals: 1, ciWatching: 12 };
  for (const fn of [adminMerges, terminalApprovals, ciBabysitter]) {
    const hit = run(fn, { shell: sh })!;
    assert.match(hit.summary, /in your shell history/);
    assert.ok(hit.receipts.every((r) => r.at === undefined && r.source === 'shell'));
  }
  assert.match(run(adminMerges, { shell: { ...sh, adminMerges: 1 } })!.summary, /\*\*once\*\*/);
});

test('shell signals count claude launches and the most launched editor', () => {
  const ev = (command: string) => ({ command, argv: command.split(' '), rawLine: command, shell: 'zsh' as const, timestamp: new Date('2026-11-01T10:00:00Z') });
  const s = buildShellSignals([ev('claude'), ev('claude --resume'), ev('/usr/local/bin/claude'), ev('code .'), ev('nvim x'), ev('nvim y'), ev('cd x && nvim z'), ev('git status')]);
  assert.equal(s.launches.claude, 3);
  assert.deepEqual(s.launches.editor, { name: 'nvim', count: 3 });
  assert.deepEqual(buildShellSignals([ev('ls')]).launches, { claude: 0 });
});

test('every id has an axis, a title and a share line; share lines and titles are static', () => {
  const ids = DETECTORS.map((d) => d.id);
  assert.equal(ids.length, 30);
  for (const id of ids) {
    assert.ok(CHARGE_AXIS[id] && PERSONAS[CHARGE_AXIS[id]], `axis ${id}`);
    assert.ok(chargeTitle[id], `title ${id}`);
    assert.ok(shareCopy[id] && !/[{}$]/.test(shareCopy[id]), `share line ${id}`);
  }
  assert.deepEqual(Object.keys(shareCopy).sort(), [...ids].sort());
  assert.deepEqual(Object.keys(chargeTitle).sort(), [...ids].sort());
  assert.equal(NO_WITNESSES_TITLE, 'Self-Service');
  assert.equal(shareCopy['cowboy-merge'], 'Approved by me. Merged by me. Admired by me.');
  assert.equal(shareCopy['late-night'], 'Nothing good is committed after 2 AM.');
  const axes = new Set(Object.values(CHARGE_AXIS));
  assert.equal(axes.size, 9, 'every persona but clean has a charge');
  const byAxis = (a: string) => (Object.keys(CHARGE_AXIS) as GitHubShameId[]).filter((id) => CHARGE_AXIS[id] === a).sort();
  assert.deepEqual(byAxis('outlaw'), ['admin-merges', 'cowboy-merge', 'force-pushes', 'friday-merges']);
  assert.deepEqual(byAxis('vampire'), ['late-night']);
});
