/**
 * GitHub source: normalized dataset types + runner contract.
 * Detectors depend on these types only, never on raw API shapes.
 */
import type { GitHubShameId, GitHubStats, Period, Receipt, ShameItem } from '../analytics/models';

// ----------------------------------------------------------------------------
// Runner
// ----------------------------------------------------------------------------

export interface GhRateLimitInfo {
  cost?: number;
  remaining?: number;
  resetAt?: string;
}

export interface GqlAnswer<T> {
  data: T;
  warnings: string[];
  /** true when fields are missing because GitHub ran out of time or resources, even after a retry */
  cut?: boolean;
}

export interface GhRunner {
  /** Returns data even when GraphQL returned partial errors (e.g. SAML-protected org nodes). */
  graphql<T>(op: string, query: string, variables: Record<string, unknown>): Promise<GqlAnswer<T>>;
  /** GET only. Path relative to api root; params become `-f k=v` with `-X GET`. */
  rest<T>(path: string, params?: Record<string, string | number>): Promise<T>;
  /** `gh --version` (not an API call; never counts against the budget). */
  version(): Promise<string>;
  /** Number of API calls actually made (cache hits don't count). */
  readonly callsMade: number;
  /** Number of responses served from the disk cache. */
  readonly cacheHits: number;
  /** Most recent GraphQL `rateLimit` block seen, if any. */
  readonly lastRateLimit: GhRateLimitInfo | null;
  /** The call budget (shared with the scheduler). */
  readonly budget: CallBudgetLike;
  /** Lets the runner key its cache by user once known. */
  setIdentity(login: string): void;
  /** 'gh' for the real runner, 'fixtures' for the fixture runner. */
  readonly kind: 'gh' | 'fixtures';
}

export interface CallBudgetLike {
  readonly max: number;
  readonly used: number;
  tryTake(): boolean;
  remaining(): number;
  shrinkTo(max: number): void;
}

export interface GhIdentity {
  login: string;
  ghVersion: string;
  host: string;
}

// ----------------------------------------------------------------------------
// Normalized dataset
// ----------------------------------------------------------------------------

export interface GhRepoRef {
  /** owner/repo */
  name: string;
  owner: string;
  isPrivate: boolean;
  /** REST search results don't report visibility; redaction treats unknown as private. */
  privacyUnknown?: boolean;
  language?: string;
  languageColor?: string;
}

export type GhReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export interface GhReview {
  author: string;
  state: GhReviewState;
  submittedAt: string;
  inlineComments: number;
  /** GitHub says the reviewer is an app */
  byBot?: boolean;
  body?: string;
  url?: string;
  /** committedDate of the commit the review was made on */
  commitDate?: string;
  comments?: { body: string; createdAt: string; url: string }[];
}

export type GhCheckState = 'SUCCESS' | 'FAILURE' | 'ERROR' | 'PENDING' | 'EXPECTED';

export interface GhRevertRef {
  url: string;
  title: string;
  mergedAt?: string;
  author?: string;
}

export interface GhPullRequest {
  repo: GhRepoRef;
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  isDraft: boolean;
  createdAt: string;
  updatedAt?: string;
  mergedAt?: string;
  closedAt?: string;
  additions: number | null;
  deletions: number | null;
  changedFiles: number | null;
  author: string;
  authorIsBot: boolean;
  mergedBy?: string;
  totalComments: number;
  reviews: GhReview[];
  reviewCount: number;
  /** checks on the last commit, as they stand now */
  headCheckState?: GhCheckState;
  /** a check on the last commit changed after the merge, so headCheckState may not be what it was merged on */
  checksMovedAfterMerge?: boolean;
  /** whether a check had failed when it was merged; only looked up when checksMovedAfterMerge */
  redAtMerge?: boolean;
  /** deep mode: rollup state of the last <=20 commits */
  commitCheckStates?: GhCheckState[];
  forcePushes?: number;
  /** login -> ISO time the review was (last) requested */
  reviewRequestedAt?: Record<string, string>;
  readyForReviewAt?: string;
  revertedBy?: GhRevertRef[];
}

export interface GhRepo {
  name: string;
  url: string;
  isPrivate: boolean;
  isArchived: boolean;
  isFork: boolean;
  pushedAt: string;
  createdAt: string;
  stars: number;
  description?: string;
  language?: string;
  languageColor?: string;
  openIssues: number;
  openPrs: number;
}

export interface GhIssue {
  repo: GhRepoRef;
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED';
  stateReason?: 'COMPLETED' | 'NOT_PLANNED' | 'DUPLICATE' | 'REOPENED';
  createdAt: string;
  closedAt?: string;
  comments: { author: string; createdAt: string; byBot?: boolean }[];
  commentCount: number;
}

export interface GhComment {
  body: string;
  createdAt: string;
  url: string;
  repo: GhRepoRef;
  number: number;
  title: string;
  isPr: boolean;
  kind: 'issue' | 'review' | 'thread';
}

export interface GhCommit {
  sha: string;
  url: string;
  repo: GhRepoRef;
  /** secrets already redacted */
  message: string;
  /** ISO with the author's original offset */
  authoredAt: string;
  localHour: number;
  /** 0 = Sunday, in the author's local offset */
  localWeekday: number;
}

/** The telling lines a commit wrote and removed, by file (fixLoop.ts). Compared, never shown. */
export interface CommitEdits {
  added: Record<string, string[]>;
  removed: Record<string, string[]>;
}

export interface GhContributions {
  total: number;
  commits: number;
  prs: number;
  reviews: number;
  issues: number;
  restricted: number;
  reposWithCommits: number;
  reposCreated: number;
  calendar: { date: string; count: number; weekday: number }[];
}

/** Search counts over the whole period. A key is absent when GitHub did not answer it. */
export interface GhCounts {
  prsOpened?: number;
  prsMerged?: number;
  prsClosedUnmerged?: number;
  prsReviewed?: number;
  issuesOpened?: number;
  issuesNotPlanned?: number;
  ignoredClosed?: number;
  pendingRequests?: number;
}

/** One calendar month, cut to the period. Dates are local YYYY-MM-DD, inclusive. */
export interface GhMonth {
  from: string;
  to: string;
  /** false when the period covers only part of this calendar month */
  full: boolean;
  commits: number;
  restricted: number;
  /** <= 5, most commits first */
  topRepos: { name: string; isPrivate: boolean; commits: number }[];
}

/** Offline gh/git signals from shell history. Never emitted. */
export interface GhShellSignals {
  terminalApprovals: number;
  terminalLgtmApprovals: number;
  adminMerges: number;
  ciWatching: number;
  forcePushes: number;
  /** from git commit -m "..." (max 500), redacted; fallback text only */
  commitMessages: { message: string; at?: string }[];
  /** editor = the most launched one */
  launches: { claude: number; editor?: { name: string; count: number } };
}

export interface GitHubDataset {
  login: string;
  contributions: GhContributions | null;
  repos: GhRepo[] | null;
  counts: GhCounts | null;
  /** your pull requests opened in the period */
  authoredPrs: GhPullRequest[] | null;
  /** your pull requests merged in the period but opened before it */
  carriedPrs: GhPullRequest[];
  /** false when carriedPrs was not read, or not to its end */
  carriedPrsComplete: boolean;
  reviewedPrs: GhPullRequest[] | null;
  openAuthoredPrs: GhPullRequest[] | null;
  pendingReviewRequests: GhPullRequest[] | null;
  issues: GhIssue[] | null;
  comments: GhComment[] | null;
  commits: GhCommit[] | null;
  /** sha -> what it changed, for the few fixes that were read; null when none were */
  commitEdits: Record<string, CommitEdits> | null;
  shell: GhShellSignals | null;
  months: GhMonth[] | null;
  /** same order as months */
  monthlyPrs: { opened: number; merged: number }[] | null;
  /**
   * repo name (lowercased) -> true when someone else committed or opened a pull request in the
   * period, false when only you (and bots) did. Absent when it could not be settled.
   */
  repoPeople: Record<string, boolean> | null;
  coverage: GitHubStats['meta']['coverage'];
  /** false when repository pages were left unread */
  reposComplete: boolean;
  /** totals reported by search (issueCount / total_count) for sampled lists */
  totalsReported?: {
    authoredPrs?: number;
    reviewedPrs?: number;
    commits?: number;
    openAuthoredPrs?: number;
    pendingReviewRequests?: number;
    issues?: number;
  };
}

// ----------------------------------------------------------------------------
// Detectors
// ----------------------------------------------------------------------------

export interface ReceiptInput {
  repo?: GhRepoRef | string;
  /** "#12" or "@abc1234"; appended to the repo label */
  suffix?: string;
  /** override label entirely (e.g. "shell history") */
  label?: string;
  source?: 'github' | 'shell';
  title?: string;
  quote?: string;
  metric?: string;
  at?: string;
  url?: string;
}

export interface DetectorContext {
  login: string;
  from: Date;
  to: Date;
  period: Period;
  now: Date;
  deep: boolean;
  /** false under --no-quotes: detectors must not put user text in summaries */
  quotes: boolean;
  /** Build a privacy-safe receipt (sanitizes title/quote, applies private-repo redaction). */
  receipt(input: ReceiptInput): Receipt;
  /** Display name for a repo (alias under --gh-redact-private). */
  repoName(repo: GhRepoRef | string): string;
  isPrivate(repo: GhRepoRef | string): boolean;
}

/** A detector result. rankShame adds the omitted fields and strips `facts`. */
export type ShameDraft = Omit<ShameItem, 'shareLine' | 'contribution' | 'rank' | 'tier'> & {
  /** internal; stripped before output */
  facts?: Record<string, string | number>;
};

export interface DetectorDef {
  id: GitHubShameId;
  /** ALL must be non-null, else skipped */
  needs: (keyof GitHubDataset)[];
  /** at least one must be non-null */
  anyOf?: (keyof GitHubDataset)[];
  tier: 'default' | 'deep';
  run(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null;
}
