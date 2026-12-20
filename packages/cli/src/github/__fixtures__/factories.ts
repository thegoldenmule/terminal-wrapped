/** Test factories for the normalized GitHub dataset. */
import type { Period, Receipt } from '../../analytics/models';
import { emptyDataset } from '../fetch';
import { buildRepoPrivacy, makeReceiptFactory } from '../privacy';
import type { GhRange } from '../range';
import type {
  DetectorContext,
  GhComment,
  GhCommit,
  GhIssue,
  GhPullRequest,
  GhRepo,
  GhRepoRef,
  GhReview,
  GitHubDataset,
  ReceiptInput,
} from '../types';
import { localTimeParts } from '../normalize';

export const LOGIN = 'octocat';
/** Fixed "now" for deterministic fixtures. */
export const NOW = new Date('2026-12-20T12:00:00Z');
export const FROM = new Date('2025-12-21T00:00:00Z');
/** What resolveGitHubRange({}, NOW) gives in UTC. */
export const PERIOD: Period = { label: '2026', kind: 'rolling', from: '2025-12-21', to: '2026-12-20', days: 365, clamped: false };
export const RANGE: GhRange = { from: FROM, to: NOW, period: PERIOD };

export const daysAgo = (d: number, base = NOW): string => new Date(base.getTime() - d * 86_400_000).toISOString();
export const plusSecs = (iso: string, s: number): string => new Date(Date.parse(iso) + s * 1000).toISOString();
export const plusMins = (iso: string, m: number): string => plusSecs(iso, m * 60);
export const plusHours = (iso: string, h: number): string => plusSecs(iso, h * 3600);

let seq = 1;

export function makeRepoRef(name = 'acme/api', over: Partial<GhRepoRef> = {}): GhRepoRef {
  return { name, owner: name.split('/')[0], isPrivate: false, language: 'TypeScript', languageColor: '#3178c6', ...over };
}

export function makeReview(over: Partial<GhReview> = {}): GhReview {
  return { author: LOGIN, state: 'APPROVED', submittedAt: daysAgo(10), inlineComments: 0, ...over };
}

export function makePr(over: Partial<GhPullRequest> = {}): GhPullRequest {
  const n = over.number ?? seq++;
  const repo = over.repo ?? makeRepoRef();
  return {
    repo,
    number: n,
    title: `Change number ${n}`,
    url: `https://github.com/${repo.name}/pull/${n}`,
    state: 'MERGED',
    isDraft: false,
    createdAt: daysAgo(30),
    additions: 50,
    deletions: 10,
    changedFiles: 3,
    author: LOGIN,
    authorIsBot: false,
    totalComments: 0,
    reviews: [],
    reviewCount: 0,
    ...over,
  };
}

export function makeRepo(over: Partial<GhRepo> = {}): GhRepo {
  const name = over.name ?? `${LOGIN}/repo-${seq++}`;
  return {
    name,
    url: `https://github.com/${name}`,
    isPrivate: false,
    isArchived: false,
    isFork: false,
    pushedAt: daysAgo(5),
    createdAt: daysAgo(900),
    stars: 0,
    language: 'TypeScript',
    languageColor: '#3178c6',
    openIssues: 0,
    openPrs: 0,
    ...over,
  };
}

/** authoredAt keeps an explicit offset (default -05:00) like REST commit search does. */
export function makeCommit(message: string, over: Partial<GhCommit> & { at?: string } = {}): GhCommit {
  const sha = over.sha ?? `${(seq++).toString(16).padStart(7, '0')}deadbeefcafebabe`.padEnd(40, '0');
  const repo = over.repo ?? makeRepoRef(`${LOGIN}/tool`);
  const authoredAt = over.authoredAt ?? over.at ?? '2026-10-21T11:25:00.000-05:00';
  const { hour, weekday } = localTimeParts(authoredAt);
  const { at: _at, ...rest } = over;
  return {
    sha,
    url: `https://github.com/${repo.name}/commit/${sha}`,
    repo,
    message,
    authoredAt,
    localHour: hour,
    localWeekday: weekday,
    ...rest,
  };
}

export function makeIssue(over: Partial<GhIssue> = {}): GhIssue {
  const n = over.number ?? seq++;
  const repo = over.repo ?? makeRepoRef('acme/web');
  return {
    repo,
    number: n,
    title: `Issue ${n}`,
    url: `https://github.com/${repo.name}/issues/${n}`,
    state: 'OPEN',
    createdAt: daysAgo(60),
    comments: [],
    commentCount: 0,
    ...over,
  };
}

export function makeComment(body: string, over: Partial<GhComment> = {}): GhComment {
  const n = over.number ?? seq++;
  const repo = over.repo ?? makeRepoRef('acme/api');
  return {
    body,
    createdAt: daysAgo(20),
    url: `https://github.com/${repo.name}/issues/${n}#issuecomment-${seq++}`,
    repo,
    number: n,
    title: `Thread ${n}`,
    isPr: false,
    kind: 'issue',
    ...over,
  };
}

export { emptyDataset };

export function makeDataset(over: Partial<GitHubDataset> = {}): GitHubDataset {
  return { ...emptyDataset(LOGIN), ...over };
}

export function makeCtx(
  ds: GitHubDataset = makeDataset(),
  over: Partial<Omit<DetectorContext, 'receipt'>> & { redactPrivate?: boolean } = {},
): DetectorContext {
  const privacy = buildRepoPrivacy(ds, over.redactPrivate ?? false);
  const quotes = over.quotes ?? true;
  const receipt: (i: ReceiptInput) => Receipt = makeReceiptFactory({ privacy, quotes });
  return {
    login: ds.login,
    from: over.from ?? FROM,
    to: over.to ?? NOW,
    period: over.period ?? PERIOD,
    now: over.now ?? NOW,
    deep: over.deep ?? false,
    quotes,
    receipt,
    repoName: (r) => privacy.name(r),
    isPrivate: (r) => privacy.isPrivate(r),
  };
}
