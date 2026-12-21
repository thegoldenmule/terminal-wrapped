/**
 * A full normalized dataset that triggers every GitHub detector at least once.
 * `dataset.sample.json` and the GraphQL/REST fixtures are generated from this (see generate.ts).
 * The calendar, months and totals are derived from one table, so they always agree.
 */
import { editsOf } from '../fixLoop';
import type { GhCommit, GhContributions, GhMonth, GhPullRequest, GhShellSignals, GitHubDataset } from '../types';
import {
  daysAgo,
  LOGIN,
  makeComment,
  makeCommit,
  makeIssue,
  makePr,
  makeRepo,
  makeRepoRef,
  makeReview,
  NOW,
  plusHours,
  plusMins,
  plusSecs,
} from './factories';

/** A fake (format-valid) GitHub token planted in user text: it must never reach the output. */
export const PLANTED_TOKEN = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';

const API = makeRepoRef('acme/api', { owner: 'acme' });
const WEB = makeRepoRef('acme/web', { owner: 'acme', language: 'JavaScript', languageColor: '#f1e05a' });
const TOOL = makeRepoRef(`${LOGIN}/tool`, { owner: LOGIN });
const SECRET = makeRepoRef(`${LOGIN}/secret-sauce`, { owner: LOGIN, isPrivate: true, language: 'Go', languageColor: '#00ADD8' });

/** Saturday 2026-12-12 12:00Z and earlier Saturdays: weekend in every timezone. */
const SATURDAYS = ['2026-12-12T12:00:00Z', '2026-11-28T12:00:00Z', '2026-11-14T12:00:00Z', '2026-10-31T12:00:00Z'];

function reviewedPrs(): GhPullRequest[] {
  const out: GhPullRequest[] = [];
  // rubber stamp: 1,240 lines approved 47s after the request, "LGTM"
  const c1 = '2026-11-03T15:00:00Z';
  out.push(
    makePr({
      repo: API,
      number: 412,
      title: 'Rewrite billing reconciliation',
      author: 'alice',
      createdAt: plusHours(c1, -2),
      mergedAt: plusHours(c1, 3),
      mergedBy: 'alice',
      additions: 1030,
      deletions: 210,
      changedFiles: 44,
      reviewRequestedAt: { [LOGIN]: c1 },
      reviews: [makeReview({ submittedAt: plusSecs(c1, 47), body: 'LGTM', url: 'https://github.com/acme/api/pull/412#pullrequestreview-1' })],
      reviewCount: 1,
    }),
  );
  // rubber stamp #2: 600 lines in 90s, empty body
  const c2 = '2026-09-10T14:00:00Z';
  out.push(
    makePr({
      repo: WEB,
      number: 88,
      title: 'Migrate forms to new validation lib',
      author: 'bob',
      createdAt: c2,
      mergedAt: plusHours(c2, 5),
      mergedBy: 'bob',
      additions: 420,
      deletions: 180,
      changedFiles: 12,
      reviews: [makeReview({ submittedAt: plusSecs(c2, 90), body: '' })],
      reviewCount: 1,
    }),
  );
  // lgtm-huge at a normal speed (2h): still zero comments on 2,100 lines
  const c3 = '2026-08-01T09:00:00Z';
  out.push(
    makePr({
      repo: API,
      number: 377,
      title: 'Vendor the payments SDK',
      author: 'carol',
      createdAt: c3,
      mergedAt: plusHours(c3, 6),
      additions: 2000,
      deletions: 100,
      changedFiles: 61,
      reviews: [makeReview({ submittedAt: plusHours(c3, 2), body: 'ship it' })],
      reviewCount: 1,
    }),
  );
  // approved then reverted
  const c4 = '2026-07-15T10:00:00Z';
  out.push(
    makePr({
      repo: API,
      number: 350,
      title: 'Cache user sessions in Redis',
      author: 'dave',
      createdAt: c4,
      mergedAt: plusHours(c4, 20),
      additions: 80,
      deletions: 5,
      reviews: [
        makeReview({ submittedAt: plusHours(c4, 4), state: 'APPROVED', body: 'Looks fine to me, nice work', inlineComments: 2 }),
      ],
      reviewCount: 2,
      revertedBy: [{ url: 'https://github.com/acme/api/pull/351', title: 'Revert "Cache user sessions in Redis"', mergedAt: plusHours(c4, 26), author: 'dave' }],
    }),
  );
  // a careful review (negative control): small, slow, with comments
  out.push(
    makePr({
      repo: API,
      number: 300,
      title: 'Small config tweak',
      author: 'erin',
      createdAt: '2026-06-01T10:00:00Z',
      additions: 12,
      deletions: 2,
      reviews: [
        makeReview({
          submittedAt: '2026-06-01T14:00:00Z',
          state: 'CHANGES_REQUESTED',
          body: 'WHY would anyone hardcode this??? This is garbage, wtf. Who wrote this?',
          inlineComments: 3,
          url: 'https://github.com/acme/api/pull/300#pullrequestreview-9',
        }),
      ],
      reviewCount: 1,
    }),
  );
  // bot babysitting: 11 dependabot approvals
  for (let i = 0; i < 11; i++) {
    const c = daysAgo(20 + i * 9);
    out.push(
      makePr({
        repo: WEB,
        number: 500 + i,
        title: `Bump lodash from 4.17.${i} to 4.17.${i + 1}`,
        author: 'dependabot[bot]',
        authorIsBot: true,
        createdAt: c,
        mergedAt: plusHours(c, 1),
        additions: 3,
        deletions: 3,
        changedFiles: 2,
        reviews: [makeReview({ submittedAt: plusMins(c, 30), body: '' })],
        reviewCount: 1,
      }),
    );
  }
  return out;
}

function authoredPrs(): GhPullRequest[] {
  const out: GhPullRequest[] = [];
  // cowboy merges in a shared repo, merged on Saturdays (friday-merges), one red
  SATURDAYS.forEach((at, i) => {
    out.push(
      makePr({
        repo: API,
        number: 600 + i,
        title: ['Hotfix prod config', 'Disable flaky test', 'Bump timeout', 'Quick fix for login'][i],
        createdAt: plusHours(at, -1),
        mergedAt: at,
        mergedBy: LOGIN,
        additions: 40 + i * 10,
        deletions: 4,
        headCheckState: i === 1 ? 'FAILURE' : 'SUCCESS',
        reviews: [],
      }),
    );
  });
  // solo self-merge in own repo (cowboy summary only)
  out.push(makePr({ repo: TOOL, number: 12, title: 'Solo change', createdAt: daysAgo(40), mergedAt: plusSecs(daysAgo(40), 19), mergedBy: LOGIN, headCheckState: 'SUCCESS' }));
  // merged red #2 (reviewed by someone, so not cowboy)
  out.push(
    makePr({
      repo: WEB,
      number: 140,
      title: 'Refactor build pipeline',
      createdAt: daysAgo(70),
      mergedAt: daysAgo(69),
      mergedBy: 'alice',
      headCheckState: 'ERROR',
      additions: 300,
      deletions: 120,
      changedFiles: 18,
      forcePushes: 14,
      reviews: [makeReview({ author: 'alice', submittedAt: daysAgo(69.5) })],
      reviewCount: 1,
    }),
  );
  // changes requested 3 rounds
  out.push(
    makePr({
      repo: API,
      number: 420,
      title: 'Add retry logic to webhooks',
      createdAt: daysAgo(50),
      mergedAt: daysAgo(40),
      mergedBy: 'bob',
      headCheckState: 'SUCCESS',
      reviews: [
        makeReview({ author: 'bob', state: 'CHANGES_REQUESTED', submittedAt: daysAgo(49) }),
        makeReview({ author: 'bob', state: 'CHANGES_REQUESTED', submittedAt: daysAgo(46) }),
        makeReview({ author: 'carol', state: 'CHANGES_REQUESTED', submittedAt: daysAgo(44) }),
        makeReview({ author: 'bob', state: 'APPROVED', submittedAt: daysAgo(41) }),
      ],
      reviewCount: 4,
    }),
  );
  // reverted 3h after merge
  out.push(
    makePr({
      repo: API,
      number: 431,
      title: 'Switch to new ORM',
      createdAt: daysAgo(30),
      mergedAt: daysAgo(29),
      mergedBy: 'carol',
      headCheckState: 'SUCCESS',
      additions: 12034,
      deletions: 8201,
      changedFiles: 214,
      reviews: [makeReview({ author: 'carol', submittedAt: daysAgo(29.2) })],
      reviewCount: 1,
      revertedBy: [{ url: 'https://github.com/acme/api/pull/432', title: 'Revert "Switch to new ORM"', mergedAt: plusHours(daysAgo(29), 3), author: 'carol' }],
    }),
  );
  // left to die: closed unmerged after 47 days
  out.push(makePr({ repo: WEB, number: 150, title: 'Experiment: dark mode v1', state: 'CLOSED', createdAt: daysAgo(120), closedAt: daysAgo(73), headCheckState: 'FAILURE' }));
  // private repo PR (redaction target)
  out.push(
    makePr({
      repo: SECRET,
      number: 7,
      title: 'Top secret launch plan',
      createdAt: daysAgo(15),
      mergedAt: daysAgo(14),
      mergedBy: LOGIN,
      headCheckState: 'SUCCESS',
      reviews: [makeReview({ author: 'alice', submittedAt: daysAgo(14.5) })],
      reviewCount: 1,
    }),
  );
  // normal green PRs so red-pr-rate has n >= 10
  for (let i = 0; i < 6; i++) {
    out.push(
      makePr({
        repo: TOOL,
        number: 20 + i,
        title: `Feature ${i}`,
        createdAt: daysAgo(100 + i * 20),
        mergedAt: daysAgo(99 + i * 20),
        mergedBy: 'alice',
        headCheckState: 'SUCCESS',
        reviews: [makeReview({ author: 'alice', submittedAt: daysAgo(99.5 + i * 20) })],
        reviewCount: 1,
      }),
    );
  }
  return out;
}

/** Planted in a diff below: what a commit changed is compared, never shown. */
export const PLANTED_DIFF_TEXT = 'billing-db-7.internal';

/**
 * The diffs of the fix spiral, as REST `commits/{sha}` answers: each one changes the line the fix
 * before it wrote.
 */
const SPIRAL_LINE = [
  'const timeoutMs = readTimeout(config);',
  'const timeoutMs = Number(process.env.BUILD_TIMEOUT);',
  'const timeoutMs = Number(process.env.BUILD_TIMEOUT ?? 30);',
  `const timeoutMs = recieveTimeout('${PLANTED_DIFF_TEXT}');`,
  'const timeoutMs = 30 * 1000;',
];
export const COMMIT_FILES = SPIRAL_LINE.slice(1).map((line, i) => ({
  sha: `b1b2c3d00000000000000000000000000000000${i + 1}`,
  files: [{ filename: 'src/build/timeouts.ts', patch: `@@ -12,3 +12,3 @@ export function build() {\n   prepare();\n-${SPIRAL_LINE[i]}\n+${line}\n   run(timeoutMs);` }],
}));

function commits(): GhCommit[] {
  const t = (iso: string) => ({ authoredAt: iso });
  const list: GhCommit[] = [
    makeCommit('wip', { repo: TOOL, sha: 'a1b2c3d000000000000000000000000000000001', ...t('2026-12-01T10:00:00.000-05:00') }),
    makeCommit('wip', { repo: TOOL, sha: 'a1b2c3d000000000000000000000000000000002', ...t('2026-11-20T10:00:00.000-05:00') }),
    makeCommit('wip', { repo: TOOL, sha: 'a1b2c3d000000000000000000000000000000003', ...t('2026-11-10T10:00:00.000-05:00') }),
    makeCommit('please work', { repo: TOOL, sha: 'a1b2c3d000000000000000000000000000000004', ...t('2026-11-09T23:10:00.000-05:00') }),
    makeCommit('fuck this build', { repo: TOOL, sha: 'a1b2c3d000000000000000000000000000000005', ...t('2026-11-09T23:40:00.000-05:00') }),
    // fix spiral: 4 fixes in 41 minutes (their diffs: COMMIT_FILES)
    makeCommit('fix build', { repo: API, sha: 'b1b2c3d000000000000000000000000000000001', ...t('2026-10-05T03:02:00.000-04:00') }),
    makeCommit('fix build again', { repo: API, sha: 'b1b2c3d000000000000000000000000000000002', ...t('2026-10-05T03:15:00.000-04:00') }),
    makeCommit('fix teh recieve handler typo', { repo: API, sha: 'b1b2c3d000000000000000000000000000000003', ...t('2026-10-05T03:30:00.000-04:00') }),
    makeCommit('try again', { repo: API, sha: 'b1b2c3d000000000000000000000000000000004', ...t('2026-10-05T03:43:00.000-04:00') }),
    // late night
    makeCommit('Add retry metrics', { repo: API, sha: 'c1b2c3d000000000000000000000000000000001', ...t('2026-09-12T03:47:00.000-07:00') }),
    // self revert (quotes the subject and SHA of the commit below it)
    makeCommit('Revert "add cache"\n\nThis reverts commit 1234567890abcdef1234567890abcdef12345678.', {
      repo: TOOL,
      sha: 'd1b2c3d000000000000000000000000000000001',
      ...t('2026-08-20T15:00:00.000-05:00'),
    }),
    makeCommit('add cache', { repo: TOOL, sha: '1234567890abcdef1234567890abcdef12345678', ...t('2026-08-19T11:00:00.000-05:00') }),
  ];
  // AI co-authored commits
  for (let i = 0; i < 6; i++) {
    list.push(
      makeCommit(`Implement parser step ${i}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, {
        repo: TOOL,
        sha: `e1b2c3d00000000000000000000000000000000${i}`,
        ...t(`2026-0${(i % 6) + 3}-1${i}T14:00:00.000-05:00`),
      }),
    );
  }
  // ordinary commits
  for (let i = 0; i < 12; i++) {
    list.push(
      makeCommit(`Improve dashboard rendering performance part ${i}`, {
        repo: i % 2 ? WEB : SECRET,
        sha: `f1b2c3d0000000000000000000000000000000${String(i).padStart(2, '0')}`,
        ...t(`2026-0${(i % 9) + 1}-0${(i % 8) + 1}T1${i % 9}:20:00.000+01:00`),
      }),
    );
  }
  return list.sort((a, b) => Date.parse(b.authoredAt) - Date.parse(a.authoredAt));
}

const COMPANY = API.name;
const SITE = WEB.name;
const SIDE = TOOL.name;
const HIDDEN = SECRET.name;

/**
 * One row per calendar month of the period. `pace` is the weekday baseline of the calendar;
 * `repos` is most-committed first. `reviews` covers reviews, issues and new repos.
 */
const YEAR: { month: string; pace: number; restricted: number; opened: number; merged: number; reviews: number; repos: string[] }[] = [
  { month: '2025-12', pace: 1, restricted: 2, opened: 0, merged: 0, reviews: 1, repos: [SIDE, COMPANY] },
  { month: '2026-01', pace: 2, restricted: 6, opened: 1, merged: 0, reviews: 3, repos: [SIDE, COMPANY, HIDDEN] },
  { month: '2026-02', pace: 2, restricted: 3, opened: 0, merged: 0, reviews: 2, repos: [HIDDEN, SIDE] },
  { month: '2026-03', pace: 3, restricted: 10, opened: 1, merged: 1, reviews: 5, repos: [COMPANY, SIDE, SITE] },
  { month: '2026-04', pace: 4, restricted: 14, opened: 2, merged: 1, reviews: 4, repos: [COMPANY, SITE] },
  { month: '2026-05', pace: 3, restricted: 8, opened: 1, merged: 0, reviews: 4, repos: [SIDE, COMPANY] },
  { month: '2026-06', pace: 2, restricted: 7, opened: 2, merged: 2, reviews: 4, repos: [SITE, SIDE, COMPANY] },
  { month: '2026-07', pace: 0, restricted: 1, opened: 1, merged: 1, reviews: 1, repos: [SIDE] },
  { month: '2026-08', pace: 3, restricted: 9, opened: 3, merged: 2, reviews: 4, repos: [COMPANY, SIDE] },
  { month: '2026-09', pace: 5, restricted: 16, opened: 1, merged: 1, reviews: 5, repos: [COMPANY, SITE, HIDDEN] },
  { month: '2026-10', pace: 6, restricted: 17, opened: 3, merged: 2, reviews: 5, repos: [COMPANY, SITE, SIDE] },
  { month: '2026-11', pace: 5, restricted: 12, opened: 4, merged: 5, reviews: 5, repos: [SITE, COMPANY] },
  { month: '2026-12', pace: 4, restricted: 7, opened: 2, merged: 2, reviews: 2, repos: [SIDE, COMPANY, HIDDEN] },
];
/** A quiet fortnight in February, strictly between two active days. */
const SILENCE = { from: '2026-02-05', to: '2026-02-19' };
const PEAK_DAY = '2026-09-11';

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

function calendar(): GhContributions['calendar'] {
  return Array.from({ length: 365 }, (_, i) => {
    const date = daysAgo(364 - i).slice(0, 10);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const day = Number(date.slice(8));
    const { pace } = YEAR.find((m) => date.startsWith(m.month))!;
    const weekend = weekday === 0 || weekday === 6;
    let count = weekend ? (day % 5 === 0 ? 1 : 0) : pace + (day % 4);
    if (pace === 0) count = [8, 21, 30].includes(day) ? 4 : 0;
    if (date >= SILENCE.from && date <= SILENCE.to) count = 0;
    if (date === PEAK_DAY) count = 41;
    return { date, count, weekday };
  });
}

/** Contributions = commits + restricted + PRs opened + reviews, per month. */
function months(): GhMonth[] {
  const days = calendar();
  return YEAR.map((m) => {
    const own = days.filter((d) => d.date.startsWith(m.month));
    const commits = sum(own.map((d) => d.count)) - m.restricted - m.opened - m.reviews;
    const isPrivate = (name: string) => name === HIDDEN;
    const shares = m.repos.length === 1 ? [1] : [0.6, 0.25, 0.1];
    return {
      from: own[0].date,
      to: own[own.length - 1].date,
      full: own[0].date.endsWith('-01') && m.month !== '2026-12',
      commits,
      restricted: m.restricted,
      topRepos: m.repos.map((name, i) => ({ name, isPrivate: isPrivate(name), commits: Math.round(commits * shares[i]) })),
    };
  });
}

function contributions(): GhContributions {
  const days = calendar();
  const ms = months();
  return {
    total: sum(days.map((d) => d.count)),
    commits: sum(ms.map((m) => m.commits)),
    prs: sum(YEAR.map((m) => m.opened)),
    reviews: 38,
    issues: 5,
    restricted: sum(YEAR.map((m) => m.restricted)),
    reposWithCommits: 4,
    reposCreated: 2,
    calendar: days,
  };
}

function shell(): GhShellSignals {
  return {
    terminalApprovals: 9,
    terminalLgtmApprovals: 6,
    adminMerges: 4,
    ciWatching: 27,
    forcePushes: 11,
    commitMessages: [{ message: 'asdf', at: '2026-11-01T10:00:00.000Z' }],
    launches: { claude: 212, editor: { name: 'code', count: 9 } },
  };
}

/** @param opts.plantToken include a fake ghp_ token in a comment (tests only; never written to JSON fixtures) */
export function buildSampleDataset(opts: { plantToken?: boolean } = {}): GitHubDataset {
  const repos = [
    makeRepo({ name: TOOL.name, pushedAt: daysAgo(2), createdAt: daysAgo(800), stars: 40 }),
    makeRepo({ name: SECRET.name, isPrivate: true, pushedAt: daysAgo(14), createdAt: daysAgo(500), language: 'Go', languageColor: '#00ADD8' }),
    makeRepo({ name: `${LOGIN}/dotfiles-legacy`, pushedAt: daysAgo(811), createdAt: daysAgo(2000), stars: 12, openIssues: 3, description: 'My old dotfiles', language: 'Shell', languageColor: '#89e051' }),
    makeRepo({ name: `${LOGIN}/half-baked-game`, pushedAt: daysAgo(200), createdAt: daysAgo(700), language: 'Rust', languageColor: '#dea584' }),
    makeRepo({ name: `${LOGIN}/todo-app-9000`, pushedAt: '2026-03-03T18:00:00Z', createdAt: '2026-03-01T09:00:00Z', description: 'The last todo app I will ever write' }),
    makeRepo({ name: `${LOGIN}/fork-of-thing`, isFork: true, pushedAt: daysAgo(900) }),
  ];

  const openAuthored = [
    makePr({ repo: API, number: 101, title: 'WIP: new auth flow', state: 'OPEN', createdAt: daysAgo(412), mergedAt: undefined }),
    makePr({ repo: WEB, number: 160, title: 'Try a CSS-in-JS rewrite', state: 'OPEN', isDraft: true, createdAt: daysAgo(120), mergedAt: undefined }),
  ];
  const pending = [
    makePr({ repo: API, number: 210, title: 'Add OpenAPI spec', author: 'erin', state: 'OPEN', createdAt: daysAgo(150), mergedAt: undefined, reviewRequestedAt: { [LOGIN]: daysAgo(143) } }),
    makePr({ repo: WEB, number: 170, title: 'Accessibility fixes', author: 'frank', state: 'OPEN', createdAt: daysAgo(20), mergedAt: undefined }),
  ];
  const issues = [
    makeIssue({ repo: makeRepoRef('bigcorp/framework', { owner: 'bigcorp' }), number: 9001, title: 'Feature request: add a dark mode toggle', state: 'CLOSED', stateReason: 'NOT_PLANNED', createdAt: daysAgo(200), closedAt: daysAgo(190) }),
    makeIssue({ repo: makeRepoRef('bigcorp/framework', { owner: 'bigcorp' }), number: 9050, title: 'Crash on startup', state: 'CLOSED', stateReason: 'DUPLICATE', createdAt: daysAgo(100), closedAt: daysAgo(99) }),
    makeIssue({ repo: WEB, number: 77, title: 'Build is slow on CI', state: 'OPEN', createdAt: daysAgo(60), comments: [{ author: 'alice', createdAt: daysAgo(58) }, { author: 'bob', createdAt: daysAgo(50) }], commentCount: 2 }),
  ];
  const comments = [
    makeComment('Good catch, you\'re right - I missed that edge case.', { repo: API, number: 420, title: 'Add retry logic to webhooks', isPr: true, createdAt: daysAgo(45) }),
    makeComment('my bad, fixed in the next push', { repo: WEB, number: 140, title: 'Refactor build pipeline', isPr: true, createdAt: daysAgo(69) }),
    makeComment('SERIOUSLY WHY IS THIS STILL BROKEN??? wtf, this is garbage', { repo: WEB, number: 77, title: 'Build is slow on CI', createdAt: daysAgo(10) }),
    makeComment(`I definately tested this.${opts.plantToken ? ` Use token ${PLANTED_TOKEN} to reproduce` : ' Works on my machine.'}`, { repo: SECRET, number: 7, title: 'Top secret launch plan', isPr: true, createdAt: daysAgo(14) }),
    makeComment('Thanks, merging now.', { repo: TOOL, number: 12, title: 'Solo change', isPr: true, createdAt: daysAgo(40) }),
  ];

  const contrib = contributions();
  const ownPrs = authoredPrs();
  const reviewed = reviewedPrs();
  const ownCommits = commits();
  const monthsTotal = YEAR.length;

  return {
    login: LOGIN,
    contributions: contrib,
    repos,
    counts: {
      prsOpened: contrib.prs,
      prsMerged: sum(YEAR.map((m) => m.merged)),
      prsClosedUnmerged: 2,
      prsReviewed: 38,
      issuesOpened: 5,
      issuesNotPlanned: 2,
      ignoredClosed: 6,
      pendingRequests: 2,
    },
    authoredPrs: ownPrs,
    carriedPrs: [],
    carriedPrsComplete: true,
    repoPeople: null,
    reviewedPrs: reviewed,
    openAuthoredPrs: openAuthored,
    pendingReviewRequests: pending,
    issues,
    comments,
    commits: ownCommits,
    commitEdits: Object.fromEntries(COMMIT_FILES.map((c) => [c.sha, editsOf(c)])),
    shell: shell(),
    months: months(),
    monthlyPrs: YEAR.map(({ opened, merged }) => ({ opened, merged })),
    coverage: {
      prs: { read: ownPrs.length, total: contrib.prs, monthsRead: monthsTotal, monthsTotal, complete: false },
      commits: { read: ownCommits.length, total: contrib.commits, monthsRead: monthsTotal, monthsTotal, complete: false },
      reviews: { read: reviewed.length, total: contrib.reviews, monthsRead: monthsTotal, monthsTotal, complete: false },
      comments: { read: comments.length, total: comments.length, monthsRead: monthsTotal, monthsTotal, complete: true },
    },
    reposComplete: true,
    totalsReported: { authoredPrs: contrib.prs, reviewedPrs: contrib.reviews, commits: contrib.commits, openAuthoredPrs: 2, pendingReviewRequests: 2, issues: 5 },
  };
}

export { NOW };
