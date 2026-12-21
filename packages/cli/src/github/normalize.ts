/**
 * Raw GraphQL / REST shapes -> normalized dataset types (source-agnostic).
 * Everything here is defensive: missing fields become null/0/undefined, never throws on shape drift.
 */
import { cleanText } from './privacy';
import type {
  GhCheckState,
  GhComment,
  GhCommit,
  GhContributions,
  GhIssue,
  GhMonth,
  GhPullRequest,
  GhRepo,
  GhRepoRef,
  GhReview,
  GhReviewState,
  GhRevertRef,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** Apps, and the ordinary user accounts that automation commits and reviews under. */
export const BOT_RE = /\[bot\]$|-bot$|^(dependabot|renovate|github-actions)|^(claude|copilot|copilot-swe-agent|copilot-pull-request-reviewer|web-flow)$/i;

export function isBotLogin(login: string | undefined, typename?: string): boolean {
  if (typename === 'Bot') return true;
  return !!login && BOT_RE.test(login);
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const numOrUndef = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);

export function ownerOf(nameWithOwner: string): string {
  return nameWithOwner.split('/')[0] ?? '';
}

// ----------------------------------------------------------------------------
// GraphQL
// ----------------------------------------------------------------------------

export function normRepoRefGql(r: Any): GhRepoRef {
  const name: string = str(r?.nameWithOwner) ?? 'unknown/unknown';
  return {
    name,
    owner: str(r?.owner?.login) ?? ownerOf(name),
    isPrivate: !!r?.isPrivate,
    language: str(r?.primaryLanguage?.name),
    languageColor: str(r?.primaryLanguage?.color),
  };
}

const CHECK_STATES = new Set(['SUCCESS', 'FAILURE', 'ERROR', 'PENDING', 'EXPECTED']);
function checkState(v: unknown): GhCheckState | undefined {
  return typeof v === 'string' && CHECK_STATES.has(v) ? (v as GhCheckState) : undefined;
}

const REVIEW_STATES = new Set(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED', 'PENDING']);
function reviewState(v: unknown): GhReviewState {
  return typeof v === 'string' && REVIEW_STATES.has(v) ? (v as GhReviewState) : 'COMMENTED';
}

function normXrefs(pr: Any): GhRevertRef[] | undefined {
  const nodes: Any[] = pr?.xrefs?.nodes ?? [];
  const out: GhRevertRef[] = [];
  for (const n of nodes) {
    const s = n?.source;
    if (!s || s.__typename !== 'PullRequest') continue;
    if (!s.merged || typeof s.title !== 'string' || !/^Revert\b/i.test(s.title)) continue;
    if (s.url && s.url === pr.url) continue;
    out.push({ url: s.url, title: s.title, mergedAt: str(s.mergedAt), author: str(s.author?.login) });
  }
  return out.length ? out : undefined;
}

function normPrState(v: unknown, mergedAt?: string): GhPullRequest['state'] {
  if (v === 'MERGED' || mergedAt) return 'MERGED';
  if (v === 'OPEN') return 'OPEN';
  return 'CLOSED';
}

/** Did any check suite that ran something change after `mergedAt`? Unread suites count as changed. */
function checksMovedAfter(commit: Any, mergedAt: string): boolean {
  const suites: Any[] = (commit?.checkSuites?.nodes ?? []).filter(Boolean);
  if (num(commit?.checkSuites?.totalCount) > suites.length) return true;
  return suites.some((s) => s.checkRuns?.totalCount !== 0 && Date.parse(s.updatedAt ?? '') > Date.parse(mergedAt));
}

const FAILED_CHECKS = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'STARTUP_FAILURE', 'ACTION_REQUIRED']);

/**
 * Had a check failed on this commit by `mergedAt`? For each check, the last run started before the
 * merge decides: a failure rerun to green in time is green, one still running is not red yet.
 * Undefined when not every run was returned.
 */
export function redAt(commit: Any, mergedAt: string): boolean | undefined {
  const at = Date.parse(mergedAt);
  if (!commit) return undefined;
  if ((commit.status?.contexts ?? []).some((c: Any) => (c?.state === 'FAILURE' || c?.state === 'ERROR') && Date.parse(c.createdAt) <= at)) return true;
  const suites: Any[] = (commit.checkSuites?.nodes ?? []).filter(Boolean);
  let whole = num(commit.checkSuites?.totalCount) <= suites.length;
  for (const s of suites) {
    const runs: Any[] = (s.checkRuns?.nodes ?? []).filter(Boolean);
    if (num(s.checkRuns?.totalCount) > runs.length) whole = false;
    const last = new Map<string, Any>();
    for (const r of runs) {
      const started = Date.parse(r.startedAt ?? '');
      const had = last.get(r.name);
      if (started <= at && (!had || started > Date.parse(had.startedAt))) last.set(r.name, r);
    }
    for (const r of last.values()) if (FAILED_CHECKS.has(r.conclusion) && Date.parse(r.completedAt ?? '') <= at) return true;
  }
  return whole ? false : undefined;
}

/**
 * Normalize a GraphQL PullRequest node (PrCore + optional Xrefs/reviews/myReviews/requests/commits).
 * @param login the analyzed user (owner of myReviews)
 */
export function normPrGql(n: Any, login: string): GhPullRequest {
  const repo = normRepoRefGql(n?.repository);
  const mergedAt = str(n?.mergedAt);
  const reviews: GhReview[] = [];
  for (const r of n?.reviews?.nodes ?? []) {
    if (!r) continue;
    reviews.push({
      author: str(r.author?.login) ?? 'ghost',
      state: reviewState(r.state),
      submittedAt: str(r.submittedAt) ?? str(n?.createdAt) ?? '',
      inlineComments: num(r.comments?.totalCount),
      ...(isBotLogin(str(r.author?.login), r.author?.__typename) ? { byBot: true } : {}),
    });
  }
  for (const r of n?.myReviews?.nodes ?? []) {
    if (!r) continue;
    reviews.push({
      author: login,
      state: reviewState(r.state),
      submittedAt: str(r.submittedAt) ?? '',
      inlineComments: num(r.comments?.totalCount),
      body: typeof r.body === 'string' ? cleanText(r.body) : undefined,
      url: str(r.url),
      commitDate: str(r.commit?.committedDate),
      comments: (r.comments?.nodes ?? [])
        .filter((c: Any) => c && typeof c.body === 'string')
        .map((c: Any) => ({ body: cleanText(c.body), createdAt: str(c.createdAt) ?? '', url: str(c.url) ?? '' })),
    });
  }
  reviews.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

  // Review requests: keep, per login, the latest request that precedes the first review by
  // that login (falling back to the latest request overall).
  let readyForReviewAt: string | undefined;
  const requestsBy = new Map<string, string[]>();
  for (const ev of n?.requests?.nodes ?? []) {
    if (!ev) continue;
    const at = str(ev.createdAt);
    if (!at) continue;
    if (ev.__typename === 'ReadyForReviewEvent') {
      if (!readyForReviewAt || at > readyForReviewAt) readyForReviewAt = at;
      continue;
    }
    const who = str(ev.requestedReviewer?.login);
    if (!who) continue;
    requestsBy.set(who, [...(requestsBy.get(who) ?? []), at]);
  }
  let reviewRequestedAt: Record<string, string> | undefined;
  for (const [who, times] of requestsBy) {
    times.sort();
    const firstReview = reviews.find((r) => r.author === who)?.submittedAt;
    const before = firstReview ? times.filter((t) => t <= firstReview) : times;
    reviewRequestedAt = reviewRequestedAt ?? {};
    reviewRequestedAt[who] = (before.length ? before : times)[(before.length ? before : times).length - 1];
  }

  const commitNodes: Any[] = n?.commits?.nodes ?? [];
  const head = commitNodes.length ? commitNodes[commitNodes.length - 1] : undefined;

  return {
    repo,
    number: num(n?.number),
    title: cleanText(str(n?.title) ?? ''),
    url: str(n?.url) ?? '',
    state: normPrState(n?.state, mergedAt),
    isDraft: !!n?.isDraft,
    createdAt: str(n?.createdAt) ?? '',
    updatedAt: str(n?.updatedAt),
    mergedAt,
    closedAt: str(n?.closedAt),
    additions: numOrNull(n?.additions),
    deletions: numOrNull(n?.deletions),
    changedFiles: numOrNull(n?.changedFiles),
    author: str(n?.author?.login) ?? 'ghost',
    authorIsBot: isBotLogin(str(n?.author?.login), n?.author?.__typename),
    mergedBy: str(n?.mergedBy?.login),
    totalComments: num(n?.totalCommentsCount),
    reviews,
    reviewCount: Math.max(num(n?.reviews?.totalCount), reviews.length),
    headCheckState: checkState(head?.commit?.statusCheckRollup?.state),
    ...(mergedAt && checksMovedAfter(head?.commit, mergedAt) ? { checksMovedAfterMerge: true } : {}),
    // filteredCount only: totalCount ignores itemTypes and counts every timeline event.
    forcePushes: numOrUndef(n?.forcePushes?.filteredCount),
    reviewRequestedAt,
    readyForReviewAt,
    revertedBy: normXrefs(n),
  };
}

export function normRepoGql(n: Any): GhRepo {
  return {
    name: str(n?.nameWithOwner) ?? 'unknown/unknown',
    url: str(n?.url) ?? '',
    isPrivate: !!n?.isPrivate,
    isArchived: !!n?.isArchived,
    isFork: !!n?.isFork,
    pushedAt: str(n?.pushedAt) ?? str(n?.createdAt) ?? '',
    createdAt: str(n?.createdAt) ?? '',
    stars: num(n?.stargazerCount),
    description: str(n?.description) ? cleanText(n.description) : undefined,
    language: str(n?.primaryLanguage?.name),
    languageColor: str(n?.primaryLanguage?.color),
    openIssues: num(n?.openIssues?.totalCount),
    openPrs: num(n?.openPrs?.totalCount),
  };
}

export function normContributionsGql(cc: Any): GhContributions | null {
  if (!cc || typeof cc !== 'object') return null;
  const calendar: GhContributions['calendar'] = [];
  for (const w of cc.contributionCalendar?.weeks ?? []) {
    for (const d of w?.contributionDays ?? []) {
      if (!d?.date) continue;
      calendar.push({ date: d.date, count: num(d.contributionCount), weekday: num(d.weekday) });
    }
  }
  return {
    total: num(cc.contributionCalendar?.totalContributions),
    commits: num(cc.totalCommitContributions),
    prs: num(cc.totalPullRequestContributions),
    reviews: num(cc.totalPullRequestReviewContributions),
    issues: num(cc.totalIssueContributions),
    restricted: num(cc.restrictedContributionsCount),
    reposWithCommits: num(cc.totalRepositoriesWithContributedCommits),
    reposCreated: num(cc.totalRepositoryContributions),
    calendar,
  };
}

/**
 * MonthlyContributions (aliases m0..) -> GhMonth[], in the order of `months`.
 * Null when any month is missing: a partial year would be stated as exact.
 */
export function normMonthsGql(user: Any, months: { fromYmd: string; toYmd: string; full: boolean }[]): GhMonth[] | null {
  if (!user || typeof user !== 'object' || !months.length) return null;
  const out: GhMonth[] = [];
  for (let i = 0; i < months.length; i++) {
    const m = user[`m${i}`];
    if (!m || typeof m !== 'object' || typeof m.totalCommitContributions !== 'number') return null;
    const topRepos = (Array.isArray(m.commitContributionsByRepository) ? m.commitContributionsByRepository : [])
      .filter((r: Any) => r && str(r.repository?.nameWithOwner))
      .map((r: Any) => ({ name: r.repository.nameWithOwner as string, isPrivate: !!r.repository.isPrivate, commits: num(r.contributions?.totalCount) }))
      .sort((a: { commits: number; name: string }, b: { commits: number; name: string }) => b.commits - a.commits || a.name.localeCompare(b.name))
      .slice(0, 5);
    out.push({
      from: months[i].fromYmd,
      to: months[i].toYmd,
      full: months[i].full,
      commits: num(m.totalCommitContributions),
      restricted: num(m.restrictedContributionsCount),
      topRepos,
    });
  }
  return out;
}

/** MonthlyPrCounts (aliases o0/g0..) -> [{opened, merged}]. Null when any count is missing. */
export function normMonthlyPrsGql(data: Any, n: number): { opened: number; merged: number }[] | null {
  if (!data || typeof data !== 'object' || n <= 0) return null;
  const out: { opened: number; merged: number }[] = [];
  for (let i = 0; i < n; i++) {
    const o = data[`o${i}`]?.issueCount;
    const g = data[`g${i}`]?.issueCount;
    if (typeof o !== 'number' || typeof g !== 'number') return null;
    out.push({ opened: o, merged: g });
  }
  return out;
}

const ISSUE_REASONS = new Set(['COMPLETED', 'NOT_PLANNED', 'DUPLICATE', 'REOPENED']);

export function normIssueGql(n: Any): GhIssue {
  return {
    repo: normRepoRefGql(n?.repository),
    number: num(n?.number),
    title: cleanText(str(n?.title) ?? ''),
    url: str(n?.url) ?? '',
    state: n?.state === 'OPEN' ? 'OPEN' : 'CLOSED',
    stateReason: ISSUE_REASONS.has(n?.stateReason) ? n.stateReason : undefined,
    createdAt: str(n?.createdAt) ?? '',
    closedAt: str(n?.closedAt),
    comments: (n?.comments?.nodes ?? [])
      .filter((c: Any) => c)
      .map((c: Any) => ({
        author: str(c.author?.login) ?? 'ghost',
        createdAt: str(c.createdAt) ?? '',
        ...(isBotLogin(str(c.author?.login), c.author?.__typename) ? { byBot: true } : {}),
      })),
    commentCount: num(n?.comments?.totalCount),
  };
}

function numberFromUrl(url: string | undefined): number {
  const m = /\/(?:issues|pull)\/(\d+)/.exec(url ?? '');
  return m ? Number(m[1]) : 0;
}

export function normCommentGql(n: Any): GhComment {
  const isPr = !!n?.pullRequest || /\/pull\/\d+/.test(n?.url ?? '');
  const repoNode = n?.repository ?? n?.issue?.repository;
  return {
    body: cleanText(typeof n?.body === 'string' ? n.body : ''),
    createdAt: str(n?.createdAt) ?? '',
    url: str(n?.url) ?? '',
    repo: normRepoRefGql(repoNode),
    number: num(n?.pullRequest?.number) || num(n?.issue?.number) || numberFromUrl(n?.url),
    title: cleanText(str(n?.pullRequest?.title) ?? str(n?.issue?.title) ?? ''),
    isPr,
    kind: 'issue',
  };
}

// ----------------------------------------------------------------------------
// Commits (REST search/commits)
// ----------------------------------------------------------------------------

/** Hour/weekday in the author's own UTC offset, read straight from the ISO string. */
export function localTimeParts(iso: string): { hour: number; weekday: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m) {
    const d = new Date(iso);
    return { hour: d.getHours(), weekday: d.getDay() };
  }
  const weekday = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return { hour: Number(m[4]), weekday };
}

export function normCommitRest(item: Any): GhCommit | null {
  const sha = str(item?.sha);
  const authoredAt = str(item?.commit?.author?.date) ?? str(item?.commit?.committer?.date);
  if (!sha || !authoredAt) return null;
  const name = str(item?.repository?.full_name) ?? 'unknown/unknown';
  const { hour, weekday } = localTimeParts(authoredAt);
  return {
    sha,
    url: str(item?.html_url) ?? '',
    repo: {
      name,
      owner: str(item?.repository?.owner?.login) ?? ownerOf(name),
      isPrivate: !!item?.repository?.private,
    },
    message: cleanText(typeof item?.commit?.message === 'string' ? item.commit.message : ''),
    authoredAt,
    localHour: hour,
    localWeekday: weekday,
  };
}

/** A Commit node from repository history. The repo is the one it was read from. */
export function normCommitGql(n: Any, repo: GhRepoRef): GhCommit | null {
  const sha = str(n?.oid);
  const authoredAt = str(n?.author?.date);
  if (!sha || !authoredAt) return null;
  const { hour, weekday } = localTimeParts(authoredAt);
  return { sha, url: str(n.url) ?? '', repo, message: cleanText(typeof n.message === 'string' ? n.message : ''), authoredAt, localHour: hour, localWeekday: weekday };
}

// ----------------------------------------------------------------------------
// REST fallback shapes
// ----------------------------------------------------------------------------

export function repoNameFromApiUrl(url: string | undefined): string {
  const m = /\/repos\/([^/]+\/[^/]+)/.exec(url ?? '');
  return m ? m[1] : 'unknown/unknown';
}

/** search/issues item -> partial PR (no size/reviews/CI). */
export function normPrRestSearch(item: Any, knownPrivacy?: Map<string, boolean>): GhPullRequest {
  const name = repoNameFromApiUrl(item?.repository_url);
  const known = knownPrivacy?.get(name.toLowerCase());
  const mergedAt = str(item?.pull_request?.merged_at);
  const login = str(item?.user?.login) ?? 'ghost';
  return {
    repo: { name, owner: ownerOf(name), isPrivate: known ?? false, privacyUnknown: known === undefined ? true : undefined },
    number: num(item?.number),
    title: cleanText(str(item?.title) ?? ''),
    url: str(item?.html_url) ?? '',
    state: mergedAt ? 'MERGED' : item?.state === 'open' ? 'OPEN' : 'CLOSED',
    isDraft: !!item?.draft,
    createdAt: str(item?.created_at) ?? '',
    updatedAt: str(item?.updated_at),
    mergedAt,
    closedAt: str(item?.closed_at),
    additions: null,
    deletions: null,
    changedFiles: null,
    author: login,
    authorIsBot: isBotLogin(login, item?.user?.type === 'Bot' ? 'Bot' : undefined),
    totalComments: num(item?.comments),
    reviews: [],
    reviewCount: 0,
  };
}

/** Enrich a partial PR with repos/{o}/{r}/pulls/{n} + /reviews. */
export function enrichPrRest(pr: GhPullRequest, pull: Any, reviews: Any[] | null): GhPullRequest {
  const out: GhPullRequest = { ...pr };
  if (pull && typeof pull === 'object') {
    out.additions = numOrNull(pull.additions);
    out.deletions = numOrNull(pull.deletions);
    out.changedFiles = numOrNull(pull.changed_files);
    out.mergedBy = str(pull.merged_by?.login) ?? out.mergedBy;
    out.isDraft = !!pull.draft;
    const priv = pull.base?.repo?.private;
    if (typeof priv === 'boolean') out.repo = { ...out.repo, isPrivate: priv, privacyUnknown: undefined };
    const lang = str(pull.base?.repo?.language);
    if (lang) out.repo = { ...out.repo, language: lang };
    out.totalComments = num(pull.comments) + num(pull.review_comments);
    const requested: Any[] = pull.requested_reviewers ?? [];
    if (requested.length) out.reviewRequestedAt = out.reviewRequestedAt ?? {};
  }
  if (Array.isArray(reviews)) {
    out.reviews = reviews
      .filter((r) => r && r.submitted_at)
      .map((r) => ({
        author: str(r.user?.login) ?? 'ghost',
        state: reviewState(r.state),
        submittedAt: r.submitted_at,
        // REST reviews don't expose inline comment counts; an empty body + approval is the best signal.
        inlineComments: 0,
        body: typeof r.body === 'string' ? cleanText(r.body) : undefined,
        url: str(r.html_url),
      }));
    out.reviewCount = out.reviews.length;
  }
  return out;
}

export function normIssueRestSearch(item: Any, knownPrivacy?: Map<string, boolean>): GhIssue {
  const name = repoNameFromApiUrl(item?.repository_url);
  const known = knownPrivacy?.get(name.toLowerCase());
  const reason = typeof item?.state_reason === 'string' ? item.state_reason.toUpperCase() : undefined;
  return {
    repo: { name, owner: ownerOf(name), isPrivate: known ?? false, privacyUnknown: known === undefined ? true : undefined },
    number: num(item?.number),
    title: cleanText(str(item?.title) ?? ''),
    url: str(item?.html_url) ?? '',
    state: item?.state === 'open' ? 'OPEN' : 'CLOSED',
    stateReason: ISSUE_REASONS.has(reason as string) ? (reason as GhIssue['stateReason']) : undefined,
    createdAt: str(item?.created_at) ?? '',
    closedAt: str(item?.closed_at),
    comments: [],
    commentCount: num(item?.comments),
  };
}

export function normRepoRest(r: Any): GhRepo {
  return {
    name: str(r?.full_name) ?? 'unknown/unknown',
    url: str(r?.html_url) ?? '',
    isPrivate: !!r?.private,
    isArchived: !!r?.archived,
    isFork: !!r?.fork,
    pushedAt: str(r?.pushed_at) ?? str(r?.created_at) ?? '',
    createdAt: str(r?.created_at) ?? '',
    stars: num(r?.stargazers_count),
    description: str(r?.description) ? cleanText(r.description) : undefined,
    language: str(r?.language),
    // REST open_issues_count includes PRs.
    openIssues: num(r?.open_issues_count),
    openPrs: 0,
  };
}
