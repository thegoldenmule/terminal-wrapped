> Superseded by roast-contract.md.

# Terminal Wrapped: GitHub (`gh`) source, implementation spec

## 0. What I checked (and sandbox caveats)

- **Repo facts:** CommonJS TS (`tsconfig.base.json`: ES2020, `module: CommonJS`). Node 22 in the sandbox. There is no test framework. `commander` is used in `packages/cli/src/index.ts`. `cli.ts` throws when no history file exists and returns early when it parses 0 events. `analytics/aggregates/secrets.ts` keeps `redactCommand` **private**, so it has to be exported or refactored. A sample `packages/web/public/stats.json` already exists for the dev server.
- **Probed live with `gh api` REST (works here):**
  - `search/issues?q=author:… is:pr` returns `total_count`, items with `pull_request.merged_at`, and the `x-ratelimit-resource: search` header with a **30/min** limit.
  - `reviewed-by:@me -author:@me created:2026-01-01..2026-12-31` works (15 results). `@me` resolves under gh auth.
  - `search/commits?q=author:<login> committer-date:…` works. **`commit.author.date` keeps the committer's original UTC offset** (e.g. `2026-10-21T11:25:00.000-05:00`), which gives the real local hour for late-night detection. Real messages contain `Co-Authored-By: Claude …` trailers, so an AI-coauthor stat is very doable.
  - In this sandbox, repo-scoped calls outside this repo and `users/{u}/events` are blocked. On the end user's machine everything, GraphQL included, works normally.
- **GraphQL shapes below were not run here** (GraphQL is blocked in the sandbox). They are written against the public GitHub schema. Each field I'm unsure of is flagged in place.

---

## 1. Fetching

### 1.1 Module layout (`packages/cli/src/github/`)

```
github/
  index.ts              collectGitHubStats(opts): Promise<GitHubStats | null>   (entry point)
  types.ts              normalized dataset types + GhRunner interface (THE CONTRACT)
  range.ts              resolveGitHubRange(filters, now) -> { from: Date; to: Date; clamped: boolean }
  runner/
    runner.ts           createGhRunner({timeoutMs, cache, budget, logger}): GhRunner (spawns gh)
    errors.ts           GhUnavailableError(reason), GhRateLimitError, GhCallError
    budget.ts           CallBudget { max; used; tryTake(): boolean; remaining() }
    semaphore.ts        tiny concurrency limiter (no deps), default 3
    cache.ts            optional disk cache (sha256 key, TTL 12h, 0600 files)
    fixtureRunner.ts    createFixtureRunner(dir|map): GhRunner   (tests + --gh-fixtures)
  queries.ts            GraphQL strings (named operations + fragments)
  fetch/
    index.ts            fetchDataset(runner, ctx, plan): Promise<GitHubDataset>  (priority/budget scheduler)
    profile.ts          Profile op: user + contributionsCollection + repos page 1 (+ Repos pages)
    counts.ts           Counts op: aliased search issueCounts
    authoredPrs.ts      AuthoredPrs op (search, paginated)
    reviewedPrs.ts      ReviewedPrs op (search, paginated)
    openLists.ts        OpenLists op: stale open PRs + pending review requests
    issues.ts           AuthoredIssues op
    comments.ts         MyComments op (user.issueComments, newest first, stop at range start)
    commits.ts          REST search/commits, quarterly windows (always REST)
    restFallback.ts     REST-only path when GraphQL fails for non-auth reasons
  normalize.ts          raw GraphQL/REST -> GhPullRequest, GhRepo, ... (source-agnostic)
  shellSignals.ts       CommandEvent[] -> GhShellSignals (offline, free)
  aggregate.ts          baseline stats (totals, activity, streaks, languages, topRepos, prs, reviews, commits)
  detectors/
    registry.ts         DetectorDef[] + runDetectors(ds, ctx) -> { items, skipped }
    reviews.ts          rubber-stamp, lgtm-huge, approved-then-reverted, ignored-reviews, bot-babysitter
    prs.ts              cowboy-merge, merged-red, red-pr-rate, changes-requested, reverted, self-revert,
                        stale-prs, draft-forever, left-to-die, force-pushes, friday-merges
    repos.ts            ghost-towns, abandoned-new-repos
    text.ts             commit-crimes, fix-spiral, typos, temper, concessions, ai-coauthor, late-night
    issues.ts           rejected-issues, ghosted-issues
    shell.ts            admin-merges, terminal-approvals, ci-babysitter
  score.ts              embarrassment score + wrongTally
  highlights.ts         GitHubStats -> Highlight[]
  __fixtures__/         raw GraphQL page JSON, REST JSON, factories.ts, dataset.sample.json
```

The text utilities are **shared with the Claude-transcripts source**, so they go in `packages/cli/src/analytics/text/`:

```
analytics/text/
  typos.ts        TYPOS: Record<string,string> (~150 entries) + findTypos(text) -> {typo, fix, index}[]
  profanity.ts    PROFANITY list + hasProfanity(text) + maskProfanity(text) ("f**k")
  tone.ts         temperScore(text) -> {score, reasons[]}; isConcession(text); LGTM_RE
  commitMsg.ts    classifyCommitMessage(subject) -> CommitCrime[]; stripTrailers(); parseCoAuthors()
  sanitize.ts     sanitizeQuote(text, {max=140}) = strip HTML comments/code fences/URLs-in-code,
                  collapse whitespace, redactSecrets, mask emails, maskProfanity, truncate with "…"
```

`secrets.ts` gets one change: export `redactSecrets(text: string): string`. It applies every entry of the existing `redactionPatterns` map, then the long-token fallback. Keep `aggregateSecrets` behaviour the same.

### 1.2 The `gh` runner

```ts
// github/types.ts
export interface GhRunner {
  /** Returns data even when GraphQL returned partial errors (e.g. SAML-protected org nodes). */
  graphql<T>(op: string, query: string, variables: Record<string, unknown>): Promise<{ data: T; warnings: string[] }>;
  /** GET only. Path relative to api root, params become -f k=v with -X GET. */
  rest<T>(path: string, params?: Record<string, string | number>): Promise<T>;
  /** Number of API calls actually made (cache hits don't count). */
  readonly callsMade: number;
}
export interface GhIdentity { login: string; ghVersion: string; host: string }
export async function detectGh(runner): Promise<GhIdentity>  // throws GhUnavailableError
```

How it works:
- Use `child_process.spawn('gh', args, { env: {...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: '', CLICOLOR: '0'} })`. Use `spawn` rather than `execFile` because GraphQL sends its body on stdin. Collect stdout/stderr, kill the child on timeout, cap stdout at 50 MB.
- **GraphQL call:** `gh api graphql --input -`, writing `JSON.stringify({query, variables})` to stdin. This avoids `-F` type-coercion problems with DateTime and null cursors.
- **REST call:** `gh api -X GET <path> -f k=v …`. **Gotcha:** without `-X GET`, `-f` turns the request into a POST. Never use `--paginate`: it ignores the budget.
- **Timeouts:** 30 s for REST, 45 s for GraphQL. On a timeout, or a GraphQL error message containing "timeout"/"Something went wrong", retry **once**. Search ops retry with `first` halved; others retry after a 1 s backoff. HTTP 502/503 also gets one retry.
- **Parse stdout as JSON regardless of exit code**, because gh prints the error body to stdout. Classify errors as follows:
  - spawn `ENOENT` → `GhUnavailableError('not-installed')`
  - exit code 4, or stderr matching `/gh auth login|HTTP 401|authentication required|token .* invalid/i` → `GhUnavailableError('not-authenticated')`
  - `/rate limit|HTTP 429|secondary rate/i`, or `HTTP 403` with a `"rate limit"` body → `GhRateLimitError`. The scheduler stops issuing calls and marks the result `partial`.
  - GraphQL `{errors, data}` with `data` non-null → return the data and push `errors[].message` (deduped) into warnings. Typical case: `FORBIDDEN` on SSO orgs.
  - GraphQL errors with `data: null` → `GhCallError`. The fetcher catches it and its dataset slot stays `null`.
- **Budget:** `CallBudget.tryTake()` runs before every non-cached call. When it returns false, the runner throws `GhBudgetExhausted`, which fetchers catch to return what they have so far.
- **Concurrency:** a semaphore of 3. GitHub's secondary rate limits penalise bursts, so keep it ≤ 4.
- **Cache (optional, cheap):** stored at `${XDG_CACHE_HOME:-~/.cache}/terminal-wrapped/gh/<sha256(host+login+op+vars)>.json`. Directory mode 0700, files 0600, TTL 12 h. Bypassed with `--gh-refresh`, disabled with `--no-gh-cache`. This matters while iterating on the UI, which re-runs the CLI a lot.
- **Verbose log** per call: `gh graphql AuthoredPrs page 2 (cost 2, remaining 4987) 1.3s`. Read `rateLimit{cost remaining resetAt}`, which every query requests.

**Detection (one call):** `detectGh` runs `gh --version` (spawn only; does not count against the API budget), then `gh api user`. That call checks auth and returns `login`. On `GhUnavailableError`, log one line and return `null`:
`GitHub: skipped (gh not installed: https://cli.github.com)` or `GitHub: skipped (run 'gh auth login')`.

### 1.3 Date range (`range.ts`)

- `--year Y` → `[Y-01-01 00:00 local, min(Y-12-31 23:59:59.999, now)]`.
- `--since` / `--until` → as given. A missing end becomes `now`; a missing start becomes `to − 365d`.
- **No filters → rolling last 365 days ending now.** A calendar-year default breaks in January.
- `contributionsCollection` rejects spans over 1 year. If the span exceeds a year, clamp `from = to − 1y` for that query only and set `meta.rangeClamped = true`.
- Search qualifiers use `YYYY-MM-DD` (`created:2025-12-20..2026-12-20`). GraphQL variables use full ISO.

### 1.4 GraphQL first; REST only for commits and as a fallback

**Recommendation:** use GraphQL for everything except commit messages. Commit search exists only in REST. GraphQL gets PR size, reviews, CI rollup, timeline events and cross-references in **one call per 25 PRs**. Doing the same in REST costs 2–3 calls per PR.

All search ops pass `$q` as a variable and use `type: ISSUE`. `L` = login. `R` = `FROM..TO` (dates).

```graphql
fragment RepoFields on Repository {
  nameWithOwner url isPrivate isArchived isFork pushedAt createdAt stargazerCount
  description primaryLanguage { name color }
  languages(first: 5, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } }
  openIssues: issues(states: OPEN) { totalCount }
  openPrs: pullRequests(states: OPEN) { totalCount }
}
fragment PrCore on PullRequest {
  number title url state isDraft createdAt updatedAt mergedAt closedAt
  additions deletions changedFiles totalCommentsCount
  author { login __typename }            # __typename "Bot" for dependabot etc.
  mergedBy { login }
  repository { nameWithOwner isPrivate owner { login } primaryLanguage { name color } }
}
fragment Xrefs on PullRequest {
  xrefs: timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], last: 10) {
    nodes { ... on CrossReferencedEvent { createdAt
      source { __typename ... on PullRequest { title url merged mergedAt author { login } } } } }
  }
}

query Profile($login: String!, $from: DateTime!, $to: DateTime!) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
    login name avatarUrl createdAt
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalIssueContributions totalPullRequestContributions
      totalPullRequestReviewContributions totalRepositoriesWithContributedCommits
      totalRepositoryContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date weekday contributionCount } } }
      commitContributionsByRepository(maxRepositories: 25) {
        contributions { totalCount } repository { nameWithOwner url isPrivate primaryLanguage { name color } } }
      pullRequestContributionsByRepository(maxRepositories: 25) { contributions { totalCount } repository { nameWithOwner } }
      pullRequestReviewContributionsByRepository(maxRepositories: 25) { contributions { totalCount } repository { nameWithOwner } }
    }
    repositories(first: 100, ownerAffiliations: [OWNER], isFork: false,
                 orderBy: {field: PUSHED_AT, direction: DESC}) {
      totalCount pageInfo { hasNextPage endCursor } nodes { ...RepoFields } }
  }
}
query Repos($login: String!, $after: String) { …same repositories connection with after… }

query Counts($login: String!, $q1: String!, …, $q9: String!) {   # first:1 is required; nodes ignored
  rateLimit { cost remaining resetAt }
  prsOpened:       search(query: $q1, type: ISSUE, first: 1) { issueCount }  # is:pr author:L created:R
  prsMerged:       search(query: $q2, …)                                     # is:pr author:L is:merged merged:R
  prsClosedUnmerged: search(query: $q3, …)                                   # is:pr author:L is:closed is:unmerged closed:R
  prsReviewed:     search(query: $q4, …)                                     # is:pr reviewed-by:L -author:L updated:>=FROM
  issuesOpened:    search(query: $q5, …)                                     # is:issue author:L created:R
  issuesNotPlanned: search(query: $q6, …)                                    # is:issue author:L reason:"not planned" closed:R
  ignoredClosed:   search(query: $q7, …)                                     # is:pr is:closed user-review-requested:L closed:R
  revertPrs:       search(query: $q8, …)                                     # is:pr author:L in:title revert created:R
  pendingRequests: search(query: $q9, …)                                     # is:pr is:open user-review-requested:L
}

query AuthoredPrs($q: String!, $first: Int!, $after: String) {
  # q = is:pr author:L created:R sort:created-desc   first = 25
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { ...PrCore ...Xrefs
      reviews(first: 30) { totalCount nodes { author { login } state submittedAt comments { totalCount } } }
      commits(last: 1) { nodes { commit { oid statusCheckRollup { state } } } }
      forcePushes: timelineItems(itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT]) { totalCount }
    } }
  }
}

query ReviewedPrs($q: String!, $login: String!, $first: Int!, $after: String) {
  # q = is:pr reviewed-by:L -author:L updated:>=FROM sort:updated-desc   first = 25
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest { ...PrCore ...Xrefs
      myReviews: reviews(author: $login, first: 10) { nodes {
        state submittedAt body url commit { committedDate }
        comments(first: 10) { totalCount nodes { body createdAt url } } } }
      requests: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT, READY_FOR_REVIEW_EVENT], first: 15) { nodes {
        __typename
        ... on ReviewRequestedEvent { createdAt requestedReviewer { ... on User { login } } }
        ... on ReadyForReviewEvent { createdAt } } }
    } }
  }
}

query OpenLists($qOpen: String!, $qPending: String!) {
  # qOpen    = is:pr is:open author:L sort:created-asc
  # qPending = is:pr is:open user-review-requested:L sort:created-asc
  rateLimit { cost remaining resetAt }
  openAuthored: search(query: $qOpen, type: ISSUE, first: 30) { issueCount nodes { ... on PullRequest { ...PrCore } } }
  pending: search(query: $qPending, type: ISSUE, first: 30) { issueCount nodes { ... on PullRequest { ...PrCore
      requests: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT], last: 5) { nodes {
        ... on ReviewRequestedEvent { createdAt requestedReviewer { ... on User { login } } } } } } } }
}

query AuthoredIssues($q: String!, $after: String) {
  # q = is:issue author:L created:R   first 50
  search(query: $q, type: ISSUE, first: 50, after: $after) { issueCount pageInfo { hasNextPage endCursor }
    nodes { ... on Issue { number title url state stateReason createdAt closedAt
      repository { nameWithOwner isPrivate owner { login } }
      comments(first: 20) { totalCount nodes { author { login } createdAt } } } } }
}

query MyComments($login: String!, $after: String) {
  user(login: $login) { issueComments(first: 100, after: $after, orderBy: {field: UPDATED_AT, direction: DESC}) {
    pageInfo { hasNextPage endCursor }
    nodes { body createdAt updatedAt url
      issue { number title repository { nameWithOwner isPrivate } } pullRequest { number } } } }
}
```

Uncertain fields:
- `stateReason: DUPLICATE` exists only on newer schemas; treat it as optional.
- If the API rejects `timelineItems { totalCount }` without `first`, add `first: 1`.
- Always use `user(login: $login)`, not `viewer`. That gives one code path for `--gh-user`. For the authenticated user it still returns private repos and restricted contributions.

**Deep mode (`--gh-deep`, off by default):** one extra op per 25 authored PRs.
- `reviewThreads(first: 30) { nodes { comments(first: 10) { nodes { author{login} body createdAt url } } } }` finds your "good catch" replies on your own PRs.
- `commits(last: 20) { nodes { commit { statusCheckRollup { state } } } }` measures true "pushed red" rate.

**REST commit fetch (`fetch/commits.ts`):**
- Split the range into **4 quarterly windows** so the sample covers the whole year, not just December. For each window: `gh api -X GET search/commits -f q="author:L author-date:A..B merge:false" -f sort=author-date -f order=desc -f per_page=100 -f page=1`.
- If budget remains, add page 2 per window.
- Use `total_count` from the first response (or the sum of windows) for `commits.total`.
- Keep `sha`, `html_url`, `commit.message`, `commit.author.date` (with its offset), `repository.full_name`, `repository.private`.
- The search API allows 30 requests/min, so a maximum of 8 calls is fine. Commit search indexes **default branches only**; note this in the UI fine print.

**Events API (`users/{u}/events`): not used.** It covers only 90 days and 300 events, and PushEvent commit payloads are no longer reliable. Everything it offers is better covered above.

**REST fallback (`restFallback.ts`):** used only when the `Profile` GraphQL op fails with a non-auth `GhCallError`, e.g. GHES without some fields or a policy block.
- Counts: `search/issues?q=…` reading `total_count`, one per count. Keep 6 counts, sequential.
- Lists: `search/issues` items, mapped to `GhPullRequest` with `additions = null`.
- Repos: `user/repos?affiliation=owner&sort=pushed&per_page=100`.
- Enrichment for the top K=12 most recent reviewed PRs: `repos/{o}/{r}/pulls/{n}` (size, merged_by) and `…/reviews` (state, submitted_at, body).
- Commits: as normal.
- No contribution calendar; `activity.byDay` is derived from fetched timestamps.
- `meta.source = 'rest'`. Detectors whose data is null are skipped, as usual.

### 1.5 Budget and priority scheduler (`fetch/index.ts`)

Default `--gh-max-calls 60`. A typical full run uses about 30–38 calls. Each fetcher declares `{ id, priority, minCalls, maxCalls, run(budgetSlice) }`.

| prio | fetcher | min | max (default caps) |
|---|---|---|---|
| 0 | detect (`gh api user`) | 1 | 1 |
| 1 | Profile (+ contributions + repos p1) | 1 | 1 |
| 2 | Counts | 1 | 1 |
| 3 | ReviewedPrs (25/page, cap 200) | 2 | 8 |
| 4 | AuthoredPrs (25/page, cap 200) | 2 | 8 |
| 5 | OpenLists | 1 | 1 |
| 6 | Commits REST (4 windows × 1–2 pages) | 4 | 8 |
| 7 | AuthoredIssues (50/page, cap 100) | 1 | 2 |
| 8 | MyComments (100/page, cap 300 or until older than FROM) | 1 | 3 |
| 9 | Repos extra pages (cap 300) | 0 | 2 |
| deep | AuthoredPrThreads | 0 | 8 |

- **Pass 1** runs every fetcher's `minCalls` in priority order, concurrently through the semaphore (cap 3).
- **Pass 2** gives the remaining budget to fetchers with `hasNextPage`, in priority order.
- Fetchers whose min doesn't fit are skipped and their ids recorded in `meta.skipped`.
- A `GhRateLimitError` anywhere aborts both passes; everything collected so far is kept and `partial` is set.
- If the first `rateLimit.remaining` is below 200, shrink the budget to `min(max, remaining/5)`.

**Progress logging** uses `logger.log`, one line per stage plus a summary:

```
[terminal-wrapped] GitHub: signed in as @octocat (gh 2.89.0) - window 2025-12-20 → 2026-12-20, budget 60 calls
[terminal-wrapped] GitHub: profile ✓  counts ✓  reviews 200/312 ✓  PRs 184 ✓  commits 400/2,931 ✓  issues 37 ✓  comments 300 ✓
[terminal-wrapped] GitHub: done in 14.2s - 33 calls, 0 skipped
```

---

## 2. Stats

### 2.1 Normalized dataset (`github/types.ts`)

Detectors depend on these types only, never on raw API shapes.

```ts
export interface GhRepoRef { name: string /* owner/repo */; owner: string; isPrivate: boolean; language?: string }
export interface GhReview { author: string; state: 'APPROVED'|'CHANGES_REQUESTED'|'COMMENTED'|'DISMISSED'|'PENDING';
  submittedAt: string; inlineComments: number; body?: string; url?: string; commitDate?: string;
  comments?: { body: string; createdAt: string; url: string }[] }
export interface GhPullRequest { repo: GhRepoRef; number: number; title: string; url: string;
  state: 'OPEN'|'CLOSED'|'MERGED'; isDraft: boolean; createdAt: string; updatedAt?: string;
  mergedAt?: string; closedAt?: string; additions: number|null; deletions: number|null; changedFiles: number|null;
  author: string; authorIsBot: boolean; mergedBy?: string; totalComments: number;
  reviews: GhReview[]; reviewCount: number; headCheckState?: 'SUCCESS'|'FAILURE'|'ERROR'|'PENDING'|'EXPECTED';
  forcePushes?: number; reviewRequestedAt?: Record<string /*login*/, string>; readyForReviewAt?: string;
  revertedBy?: { url: string; title: string; mergedAt?: string; author?: string }[] }
export interface GhRepo { name: string; url: string; isPrivate: boolean; isArchived: boolean; isFork: boolean;
  pushedAt: string; createdAt: string; stars: number; description?: string; language?: string; languageColor?: string;
  languages: { name: string; color?: string; bytes: number }[]; openIssues: number; openPrs: number }
export interface GhIssue { repo: GhRepoRef; number: number; title: string; url: string; state: 'OPEN'|'CLOSED';
  stateReason?: 'COMPLETED'|'NOT_PLANNED'|'DUPLICATE'|'REOPENED'; createdAt: string; closedAt?: string;
  comments: { author: string; createdAt: string }[]; commentCount: number }
export interface GhComment { body: string; createdAt: string; url: string; repo: GhRepoRef; number: number;
  title: string; isPr: boolean; kind: 'issue'|'review'|'thread' }
export interface GhCommit { sha: string; url: string; repo: GhRepoRef; message: string;
  authoredAt: string /* ISO with original offset */; localHour: number; localWeekday: number }
export interface GhContributions { total: number; commits: number; prs: number; reviews: number; issues: number;
  restricted: number; reposWithCommits: number; reposCreated: number;
  calendar: { date: string; count: number; weekday: number }[];
  byRepo: { name: string; url: string; isPrivate: boolean; language?: string; languageColor?: string;
            commits: number; prs: number; reviews: number }[] }
export interface GhCounts { prsOpened: number; prsMerged: number; prsClosedUnmerged: number; prsReviewed: number;
  issuesOpened: number; issuesNotPlanned: number; ignoredClosed: number; revertPrs: number; pendingRequests: number }
export interface GhShellSignals { /* see 5.3 */ }

export interface GitHubDataset {
  login: string; name?: string; avatarUrl?: string; accountCreatedAt?: string;
  contributions: GhContributions | null; repos: GhRepo[] | null; counts: GhCounts | null;
  authoredPrs: GhPullRequest[] | null; reviewedPrs: GhPullRequest[] | null;
  openAuthoredPrs: GhPullRequest[] | null; pendingReviewRequests: GhPullRequest[] | null;
  issues: GhIssue[] | null; comments: GhComment[] | null; commits: GhCommit[] | null;
  shell: GhShellSignals | null;
}
export interface DetectorContext { login: string; from: Date; to: Date; now: Date; deep: boolean }
```

### 2.2 Output model (add to `analytics/models.ts`, mirror verbatim in `packages/web/src/api/types.ts`)

```ts
export interface Receipt {            // shared shape; the Claude source should reuse it
  source: 'github' | 'claude' | 'shell';
  label: string;                      // "octo/api#412" | "octo/api@a1b2c3d" | "~/.zsh_history"
  title?: string;                     // PR/issue title or commit subject (sanitized)
  quote?: string;                     // sanitized, <=140 chars, profanity-masked
  metric?: string;                    // "1,240 lines approved in 47s"
  at?: string;                        // ISO
  url?: string;                       // omitted for private repos when redacting
}

export type GitHubShameId =
  | 'rubber-stamp' | 'lgtm-huge' | 'approved-then-reverted' | 'bot-babysitter' | 'ignored-reviews'
  | 'cowboy-merge' | 'merged-red' | 'red-pr-rate' | 'changes-requested' | 'reverted' | 'self-revert'
  | 'stale-prs' | 'draft-forever' | 'left-to-die' | 'force-pushes' | 'friday-merges'
  | 'ghost-towns' | 'abandoned-new-repos'
  | 'commit-crimes' | 'fix-spiral' | 'typos' | 'temper' | 'concessions' | 'ai-coauthor' | 'late-night'
  | 'rejected-issues' | 'ghosted-issues'
  | 'admin-merges' | 'terminal-approvals' | 'ci-babysitter';

export interface ShameItem {
  id: GitHubShameId;
  title: string;            // "Rubber Stamp Award"
  summary: string;          // markdown-bold allowed, like Highlight.description
  count: number;
  severity: 1 | 2 | 3;
  metric?: { label: string; value: number; unit?: string };  // e.g. {label:'lines/min record', value: 3694}
  receipts: Receipt[];      // <= 5, worst first
}

export interface GitHubStats {
  meta: {
    login: string; name?: string; avatarUrl?: string; accountCreatedAt?: string;
    range: { from: string; to: string }; rangeClamped: boolean; timezone: string;
    source: 'graphql' | 'rest'; apiCalls: number; maxCalls: number; cached: boolean;
    partial: boolean; skipped: string[]; warnings: string[]; redactedPrivate: boolean;
    sampled: { authoredPrs: number; reviewedPrs: number; commits: number; comments: number };
  };
  totals: {
    contributions: number; commits: number; prsOpened: number; prsMerged: number; prsClosedUnmerged: number;
    prsOpenNow: number; reviewsGiven: number; approvals: number; changesRequestedGiven: number;
    issuesOpened: number; comments: number; reposContributedTo: number; reposOwned: number;
    reposCreated: number; restrictedContributions: number; linesAdded: number; linesDeleted: number;
  };
  activity: {
    byDay: { date: string; count: number }[];
    byHour: { hour: number; count: number }[];        // commits(local offset) + PRs + reviews (machine tz)
    byWeekday: { weekday: number; count: number }[];  // 0=Sun
    longestStreak: { days: number; start?: string; end?: string };
    currentStreak: number;
    busiestDay: { date: string; count: number } | null;
    weekendShare: number;                             // 0..1
  };
  topRepos: { name: string; url?: string; isPrivate: boolean; language?: string;
              commits: number; prs: number; reviews: number }[];   // <= 10
  languages: { name: string; color?: string; share: number }[];    // <= 8, share sums to 1
  prs: { medianHoursToMerge: number | null; avgHoursToMerge: number | null;
         fastestMerge: Receipt | null; slowestMerge: Receipt | null;
         biggest: Receipt | null; avgLinesChanged: number | null; mergeRate: number | null };
  reviews: { medianResponseHours: number | null; topAuthorsYouReviewed: { login: string; count: number }[];
             topReviewersOfYou: { login: string; count: number }[] };
  commits: { analyzed: number; total: number; aiCoauthored: number; aiCoauthors: { name: string; count: number }[];
             avgSubjectLength: number; shortest: Receipt | null; longest: Receipt | null;
             topWords: { word: string; count: number }[] };
  shame: {
    items: ShameItem[];                                // sorted by severity desc, then count desc
    score: number;                                     // 0..100
    scoreLabel: string;                                // "Squeaky Clean" | "Mildly Chaotic" | "Menace" | "Legendary Disaster"
    wrongTally: { total: number; reverted: number; selfReverts: number; concessions: number;
                  notPlanned: number; changesRequested: number };
  };
  shell: GhShellSignals | null;
  highlights: Highlight[];
}
```

Changes to `Stats`:
- `github?: GitHubStats`
- `meta.sources: { shell: boolean; github: boolean; claude?: boolean }`. Coordinate the `claude` key with the sibling planner.

### 2.3 Baseline aggregates (`aggregate.ts`), with sources

- **totals:** prefer `contributions` and `counts`, which are exact. Fall back to counting sampled lists.
  - `approvals` / `changesRequestedGiven` come from `reviewedPrs[].reviews` by login with submittedAt in range.
  - `prsOpenNow` = `openAuthoredPrs.issueCount`.
  - Lines added/deleted are summed over authored PRs in range (state MERGED).
- **activity.byDay:** the contribution calendar. In REST mode, derive it from commit and PR timestamps.
- **activity.byHour / byWeekday:** commit `localHour` uses the original offset. PR createdAt and review submittedAt are converted to machine local time. Weekdays are taken from local dates.
- **Streaks:** consecutive days with `count > 0` in the calendar. Current streak counts back from today (or yesterday if today is 0).
- **languages:** bytes from `repos[].languages`, weighted by the repo's commit count in `contributions.byRepo`. Unknown repos get weight 1.
- **topRepos:** `contributions.byRepo`, merged across the commits/PRs/reviews lists. Sorted by `commits + 2*prs + reviews`.
- **prs:** merged authored PRs; hours = (mergedAt − createdAt). `biggest` is the max `additions + deletions`, with metric `"+12,034 / −8,201 across 214 files"`. Merge rate = merged / (merged + closedUnmerged).
- **reviews:** median response = submittedAt − request anchor (2.4 rubber-stamp anchor) over your first review per PR. Top authors you reviewed come from `reviewedPrs[].author`; top reviewers of you come from `authoredPrs[].reviews[].author` excluding yourself and bots.
- **commits:** subject = first line. Merge commits are already excluded. Top words: lowercase subjects minus stopwords and conventional-commit prefixes, top 10.

### 2.4 Embarrassment detectors

Defaults: `BOT = authorIsBot || /\[bot\]$|^(dependabot|renovate|github-actions)/`. "In range" uses the relevant timestamp. Receipts are sorted worst-first, max 5. Severity runs 1→3.

| id | needs (dataset keys) | fetch op(s) | tier | heuristic |
|---|---|---|---|---|
| **rubber-stamp** | reviewedPrs | ReviewedPrs | default | For each of your `APPROVED` reviews on a non-bot PR: `lines = additions+deletions`; `anchor = max(createdAt, readyForReviewAt, reviewRequestedAt[login] ≤ submittedAt, commitDate ≤ submittedAt)`; `secs = submittedAt − anchor`; `lpm = lines / max(secs/60, 0.25)`. Flag if `lines ≥ 100 && inlineComments == 0 && (body empty \|\| LGTM_RE) && (lpm ≥ 200 \|\| (lines ≥ 500 && secs ≤ 120))`. Severity is 3 if any flagged PR has ≥1000 lines, 2 if ≥500, else 1. `metric = {label:'fastest read', value: max lpm, unit:'lines/min'}`. Receipt metric: `"1,240 lines in 47s"`. `LGTM_RE = /^\s*(lgtm\|looks good( to me)?\|ship ?it\|👍\|:shipit:\|:\+1:\|approved?\|nice\|✅\|🚀)[\s.!]*$/i` |
| **lgtm-huge** | reviewedPrs | ReviewedPrs | default | `APPROVED` with no inline comments on a PR with `lines ≥ 1000 \|\| changedFiles ≥ 40`, at any speed. Quote = review body if any. |
| **approved-then-reverted** | reviewedPrs | ReviewedPrs (xrefs) | default | You approved it, it merged, and some `revertedBy` entry exists. Revert = xref source PR with `/^Revert\b/i` title and `merged`. Also counts toward wrongTally? No: count it separately. |
| **bot-babysitter** | reviewedPrs | ReviewedPrs | default | Count of approvals on BOT PRs (dependabot). Light roast, severity 1 when count ≥ 10. |
| **ignored-reviews** | pendingReviewRequests, counts | OpenLists, Counts | default | Open PRs where you are still a requested reviewer; `waited = now − (requests[login] ?? createdAt)`. Flag those with waited ≥ 7d. Plus `counts.ignoredClosed`: PRs that closed while still waiting on you. `count = flagged + ignoredClosed`. Severity 3 if any waited ≥ 90d or ignoredClosed ≥ 20. Receipt metric: `"waiting 143 days"`. |
| **cowboy-merge** | authoredPrs | AuthoredPrs | default | Merged, `mergedBy == login`, zero non-self/non-bot reviews, and `repo.owner != login` (shared repo). Solo repos are reported only in the summary ("plus N in your own repos, no witnesses"). |
| **merged-red** | authoredPrs | AuthoredPrs | default | Merged && `headCheckState ∈ {FAILURE, ERROR}`. Severity 3 if ≥5. |
| **red-pr-rate** | authoredPrs | AuthoredPrs (deep: per-commit rollups) | default | `% of authored PRs with headCheckState FAILURE/ERROR` among PRs with any state. Emit if ≥ 15% and n ≥ 10. In deep mode, use the share of red commits instead. |
| **changes-requested** | authoredPrs | AuthoredPrs | default | Per PR, count non-self `CHANGES_REQUESTED` reviews. Emit PRs with ≥ 2 rounds; metric = max rounds. Total rounds feed `wrongTally.changesRequested`. |
| **reverted** | authoredPrs | AuthoredPrs (xrefs) | default | Your merged PR has `revertedBy` (merged revert by anyone). Severity 3 if any revert came within 24h of merge. Metric `"reverted 3h after merge"`. Feeds wrongTally. |
| **self-revert** | commits, counts | Commits REST, Counts | default | Commits whose message matches `/^Revert "/` or `/This reverts commit [0-9a-f]{7,}/`, plus `counts.revertPrs`. Feeds wrongTally. |
| **stale-prs** | openAuthoredPrs | OpenLists | default | Open, non-draft, age ≥ 30d. Severity 2 at ≥ 90d, 3 at ≥ 365d. Metric `"open 412 days"`. |
| **draft-forever** | openAuthoredPrs | OpenLists | default | `isDraft` and age ≥ 60d. |
| **left-to-die** | authoredPrs | AuthoredPrs | default | Closed unmerged with `closedAt − createdAt ≥ 30d`. |
| **force-pushes** | authoredPrs (+shell) | AuthoredPrs | default | Sum of `forcePushes` + `shell.forcePushes`. Emit if ≥ 10. Receipt = PR with the most force pushes, metric `"force-pushed 14×"`. |
| **friday-merges** | authoredPrs | AuthoredPrs | default | Merged on local Friday ≥ 16:00, or on Sat/Sun. Emit if ≥ 3. |
| **ghost-towns** | repos | Profile (+Repos) | default | Owned, non-fork, non-archived, `now − pushedAt ≥ 180d` (severity 2; ≥365d → 3). `90–180d` = "dusty", mentioned in the summary only. Receipts are the oldest first, metric `"last push 611 days ago · 3 open issues · ★12"`. Extra burn when stars > 0 or openIssues > 0. |
| **abandoned-new-repos** | repos | Profile | default | `createdAt` within range, `pushedAt − createdAt ≤ 7d`, and `now − pushedAt ≥ 60d`. Summary: "created and abandoned within a week". |
| **commit-crimes** | commits (+shell.commitMessages) | Commits REST | default | `classifyCommitMessage(subject)` returns categories. **lazy:** `^(wip\|fix(es\|ed)?\|update[sd]?\|changes?\|stuff\|asdf+\|test(ing)?\|tmp\|temp\|minor\|misc\|cleanup\|lint\|commit\|\.+\|-+\|[a-z]{1,2})$`. **desperate:** `please work\|plz\|pls\|why+\b\|finally\|hopefully\|try again\|attempt \d+\|one more\|again\b\|i hate`. **oops:** `oops\|whoops\|my bad\|forgot\|derp\|ugh`. **profane:** `hasProfanity`. **shouting:** ≥ 8 letters and ≥ 80% uppercase. **stutter:** repeated word `\b(\w+)\s+\1\b` ("fix fix"). Count = commits with any category; receipts prefer profane > desperate > lazy. Also report `topCrime: {message, count}` (most repeated identical lazy subject) in the summary. |
| **fix-spiral** | commits | Commits REST | default | Sort by repo, then time. Find runs of ≥ 3 consecutive commits, each ≤ 60 min apart, every subject matching `/\b(fix(es\|ed)?\|typo\|oops\|again\|revert\|try)\b/i`. Report the longest; metric `"7 fixes in 41 minutes"`. Also count `/fix(ed)? typo/i` commits. |
| **typos** | commits, authoredPrs, issues, comments (any non-null) | any | default | `findTypos` on commit subjects+bodies (trailers stripped), your PR/issue titles, and your comment bodies. Skip `` `code` `` spans, fenced blocks and URLs; whole-word, case-insensitive. Output top typos in the summary ("**teh** ×9, **recieve** ×4") with receipts. Irony bonus: a typo inside a "fix typo" commit gets severity +1. |
| **temper** | comments, reviewedPrs (myReviews bodies+comments), commits | MyComments, ReviewedPrs, Commits | default | `temperScore(text)`: profanity +3, `[!?]{3,}` +1, shouting (≥12 letters, ≥70% caps) +2, phrase list +2 (`/\b(wtf\|seriously\|why would (you\|anyone)\|this is (wrong\|broken\|garbage)\|come on\|for the (last\|love)\|again\?\|who wrote this\|ffs\|smh)\b/i`). Flag at score ≥ 3. Your own text only. Quotes are sanitized and masked. |
| **concessions** | comments (+deep threads) | MyComments | default (deep adds thread replies) | `isConcession`: `/\b(you'?re (absolutely \|totally )?right\|good (catch\|call\|point)\|nice catch\|my (bad\|mistake)\|i was wrong\|fair point\|you are correct\|d'?oh\|brain ?fart\|silly me\|oops)\b/i`. Feeds wrongTally. Title: "Humble Pie". |
| **ai-coauthor** | commits | Commits REST | default | `parseCoAuthors` on `Co-authored-by: Name <email>` trailers. AI if name/email matches `/claude\|anthropic\|copilot\|cursor\|codex\|openai\|gemini\|devin\|aider\|windsurf/i`, or the message contains `🤖 Generated with`. Emit if ≥ 10% of analyzed commits; break down by co-author. |
| **late-night** | commits | Commits REST | default | Commits with localHour 0–4. Emit if ≥ 5% or ≥ 20. Receipt = latest-hour commit, metric `"3:47 AM"`. |
| **rejected-issues** | issues, counts | AuthoredIssues, Counts | default | `stateReason NOT_PLANNED \| DUPLICATE`; count uses `counts.issuesNotPlanned` when available. Feeds wrongTally. |
| **ghosted-issues** | issues | AuthoredIssues | default | Open, age ≥ 30d, ≥ 1 comment by someone else after createdAt, and **no** comment by you. "They replied. You didn't." |
| **admin-merges** | shell | none (history) | default | `gh pr merge … --admin` count. |
| **terminal-approvals** | shell | none | default | `gh pr review … (--approve\|-a)` count. Worse if `-b/--body` matches LGTM_RE: "approved from the terminal without opening the diff". |
| **ci-babysitter** | shell | none | default | `gh run watch`, `gh run rerun`, `gh pr checks --watch` count ≥ 10. |

**Registry contract:**

```ts
export interface DetectorDef {
  id: GitHubShameId;
  needs: (keyof GitHubDataset)[];   // ALL must be non-null, else skipped
  anyOf?: (keyof GitHubDataset)[];  // at least one non-null (typos/temper)
  tier: 'default' | 'deep';
  run(ds: GitHubDataset, ctx: DetectorContext): ShameItem | null;  // null = nothing embarrassing
}
```

`runDetectors` catches per-detector exceptions. On a throw it logs verbose and adds the id to `meta.skipped`, so one broken detector never breaks the run.

**Score (`score.ts`):**
- `raw = Σ severity × log2(1 + count) × weight[id]`. Weights: 1.0 default; 1.5 for rubber-stamp, merged-red, reverted, temper, ghost-towns.
- `score = round(100 × (1 − e^(−raw/25)))`.
- Labels: <15 "Squeaky Clean", <40 "Mildly Chaotic", <70 "Menace", otherwise "Legendary Disaster".

---

## 3. Privacy

- **Network:** the only traffic is the user's own `gh` talking to their configured host. No new network dependencies and no telemetry. Respect `GH_HOST` / GHES implicitly through gh; links come from returned `url` fields.
- **Data kept:** no PR/issue bodies are stored. Only titles, your own review/comment/commit text as sanitized quotes (≤140 chars via `sanitizeQuote`), and other people's logins (for top-reviewer lists).
- **Sanitizing:**
  - `sanitizeQuote` applies `redactSecrets` (from `secrets.ts`), masks emails to `[email]`, strips `<!-- … -->` (e.g. machine metadata in PR bodies), drops fenced code, collapses whitespace and masks profanity.
  - Commit messages pass through `redactSecrets` before classification. Receipt quotes always go through `sanitizeQuote`.
- **`--gh-redact-private`:** private repos become stable aliases (`private-repo-1`), and `url`/`title`/`quote` are dropped from their receipts while metrics stay. This is the right mode for sharing screenshots.
- **Local exposure:**
  - `stats.json` is served on localhost only (unchanged).
  - With `--json` and GitHub data present, log: `Note: output contains private repository names/titles; use --gh-redact-private before sharing.`
  - Cache files are mode 0600 under the user cache directory, with a 12 h TTL. `--no-gh-cache` disables them.

---

## 4. Highlights / roast lines (`github/highlights.ts`)

Return at most 8: up to 6 roasts ordered by shame severity × count, plus at least 1 positive. Use `**bold**` like the existing highlights. IDs carry a `gh-` prefix; `iconKey` values are suggestions for the UI agent.

| id | condition | title | description template |
|---|---|---|---|
| gh-rubber-stamp | rubber-stamp | Rubber Stamp Champion | You approved **{n}** PRs faster than humanly readable. Record: **{lines}** lines in **{secs}s**. Bold. |
| gh-lgtm-huge | lgtm-huge | LGTM, Allegedly | **{n}** approvals on 1,000+ line diffs with zero comments. You either trust everyone or read nothing. |
| gh-left-on-read | ignored-reviews | Left on Read | **{pending}** review requests still waiting on you, the oldest for **{days} days**. **{closed}** PRs gave up and merged without you. |
| gh-ghost-towns | ghost-towns | Mayor of Ghost Town | **{n}** of your repos haven't seen a push in 6+ months. **{oldest}** last saw you **{days}** days ago. |
| gh-cowboy | cowboy-merge | Cowboy Merger | You self-merged **{n}** PRs in shared repos without a single review. Yeehaw. |
| gh-merged-red | merged-red | Merged on Red | **{n}** PRs merged with failing checks. CI is just a suggestion, right? |
| gh-reverted | reverted / self-revert | Ctrl+Z Energy | **{n}** of your PRs got reverted. Fastest: **{hours}h** after merge. |
| gh-commit-crimes | commit-crimes | Commit Message Crimes | **{n}** commits with messages like "**{topCrime}**". Future you is furious. |
| gh-fix-spiral | fix-spiral | The Fix Spiral | **{k}** "fix" commits in **{mins}** minutes in **{repo}**. It worked eventually. Probably. |
| gh-typos | typos | Speling Bee | You typed **{typo}** **{n}** times. It's "{fix}". |
| gh-temper | temper | Keyboard Warrior | **{n}** comments where the caps lock and exclamation marks came out. We've redacted the worst. |
| gh-humble-pie | concessions | Humble Pie | You said "good catch" or "you're right" **{n}** times. Growth! |
| gh-wrong | wrongTally.total ≥ 5 | Times You Were Wrong | **{total}** documented instances: {n} reverts, {n} concessions, {n} rejected issues. |
| gh-stale-prs | stale-prs | PR Graveyard | **{n}** of your PRs are rotting open. The oldest turns **{days}** days old today. |
| gh-ai | ai-coauthor | Co-Authored-By: Robots | **{pct}%** of your commits had an AI co-author. **{top}** did a lot of typing. |
| gh-late-night | late-night | Commit After Midnight | **{n}** commits between midnight and 5am. Latest: **{time}**. |
| gh-friday | friday-merges | Friday Deployer | **{n}** merges on Friday afternoon or the weekend. Living dangerously. |
| gh-streak (positive) | longestStreak ≥ 7 | Contribution Streak | **{days}** days in a row of green squares. |
| gh-reviewer (positive) | reviewsGiven > prsOpened && reviews ≥ 20 | Review Hero | You reviewed **{r}** PRs and opened **{p}**. Team player. |
| gh-shipper (positive) | prsMerged ≥ 50 | Shipping Machine | **{n}** PRs merged, median **{h}h** to merge. |
| gh-top-repo (positive) | topRepos[0] | Home Repo | **{repo}** got **{n}** of your commits this year. |

---

## 5. CLI integration

### 5.1 Flags (`src/index.ts`)

```
--no-gh                     Skip GitHub analysis (default: auto-detect gh + auth)
--gh-user <login>           Analyze another user's public activity (default: authenticated user)
--gh-max-calls <n>          Max GitHub API calls (default 60)
--gh-deep                   Enable expensive detectors (review-thread replies, per-commit CI)
--gh-refresh                Ignore cached GitHub responses
--no-gh-cache               Do not read/write the GitHub response cache
--gh-redact-private         Alias private repo names, drop their titles/links
--gh-fixtures <dir>         (hidden/dev) use fixture runner instead of gh; for UI dev + tests
--no-history                Skip shell history (useful with GitHub/Claude-only runs)
```

Add the matching fields to `CLIOptions`: `gh: boolean; ghUser?; ghMaxCalls: string; ghDeep?; ghRefresh?; ghCache: boolean; ghRedactPrivate?; ghFixtures?; history: boolean`.

### 5.2 `cli.ts` flow refactor

1. `const filters = parseDateFilters(options)`.
2. Start GitHub in parallel, since it is the slow part: `const ghPromise = options.gh ? collectGitHubStats({ runner, login: options.ghUser, filters, maxCalls, deep, redactPrivate, logger, shellEvents: () => events }) : Promise.resolve(null)`.
   - Shell signals need the events, so pass a getter, or call `buildShellSignals(events)` after both resolve and attach it. Simplest: compute shell signals in `cli.ts` after parsing and merge them into the dataset before detectors run. To make that work, `collectGitHubStats` is split into `fetchDataset` and `buildGitHubStats(dataset, ctx)`.
3. **Shell history becomes optional.**
   - `resolveHistoryPath` returns `null` instead of throwing when auto-detect fails.
   - A missing or unreadable file, or 0 events, is a **warning**, not fatal, *if* another source is enabled.
   - It stays fatal (today's behaviour and message) only when there is no history **and** `--no-gh` was given (or gh is unavailable) and no other source exists.
   - Remove the early `return` on 0 events or 0 filtered events; make that decision after all sources resolve.
4. `const stats = calculateStats(filteredEvents, filters)` must work with `[]`. Check that the aggregates and `generateHighlights` handle 0 totals: `destructiveRatio` divides by `totalCommands`, which gives NaN, and NaN < 0.001 is false, so it's harmless but should be guarded.
5. Set `stats.github = await ghPromise ?? undefined` and `stats.meta.sources = { shell: events.length > 0, github: !!stats.github }`.
6. If no source produced data, warn and exit, as today.
7. Clean up the cosmetic bug where `filterEventsByDate` and `calculateStats` both filter by date (they double-filter).

**Notes for the UI agent:** the web app must cope with `sources.shell === false`, i.e. empty `topCommands` and similar fields. Today `HeroSummary` takes `topCommands[0] || null`.

### 5.3 Shell signals (`github/shellSignals.ts`, free and offline)

```ts
export interface GhShellSignals {
  ghCommands: number;
  topSubcommands: { cmd: string; count: number }[];   // "gh pr create", "gh pr checkout" … top 8
  terminalApprovals: number; terminalLgtmApprovals: number;   // gh pr review --approve [-b lgtm]
  adminMerges: number;                                // gh pr merge --admin
  ciWatching: number;                                 // gh run watch|rerun, gh pr checks --watch
  authLogins: number;                                 // gh auth login
  reposCreated: number;                               // gh repo create
  forcePushes: number;                                // git push -f|--force|--force-with-lease
  amends: number;                                     // git commit --amend
  commitMessages: { message: string; at?: string }[]; // from git commit -m "..." (max 500), redacted
}
```

Parse from `CommandEvent.argv`, which is already tokenized, so quoted `-m` messages arrive intact. Restrict to the date range when timestamps exist.

When `ds.commits` is null (no gh, or the budget ran out), the commit-crimes, typos and fix-spiral detectors fall back to `shell.commitMessages`. This lets the shell-only path produce a roast too. Mark those receipts `source: 'shell'`, `label: 'shell history'`. Keep fix-spiral time gating only when timestamps exist.

---

## 6. Testing

- **Setup:**
  - Add a `tsx` devDependency to `packages/cli` and `"test": "node --import tsx --test \"src/**/*.test.ts\""`. Node ≥ 21 supports `--test` globs; the sandbox has 22.
  - Add root `"test": "pnpm -r --if-present test"`.
  - Exclude tests from the build in `packages/cli/tsconfig.json`: `"exclude": ["src/**/*.test.ts", "src/**/__fixtures__/**"]`. `resolveJsonModule` is already on.
- **Fixtures (`github/__fixtures__/`):**
  - `factories.ts`: `makePr(over)`, `makeReview(over)`, `makeRepo(over)`, `makeCommit(msg, over)`, `makeIssue`, `makeComment`, `emptyDataset(login)`. Most detector tests build tiny datasets with these: one positive and one or two negatives per threshold edge. Examples: a 600-line approval in 90s flags; the same diff in 30 min doesn't; a bot PR doesn't; a solo-repo self-merge isn't cowboy.
  - `graphql/<Op>.page1.json` (+ `page2` with `hasNextPage:false`), including one response with `errors[{type:'FORBIDDEN'}]` and partial `data`. Also `rest/searchCommits.q1.json`. Shape these by hand from the queries above; a maintainer can later replace them with real redacted captures using `gh api graphql --input q.json`.
  - `dataset.sample.json`: a full normalized dataset that triggers every detector at least once. It drives an end-to-end `buildGitHubStats` test and generates the **sample `github` block for `packages/web/public/stats.json`**, so UI work can start before fetchers exist.
- **Mock runner:** `createFixtureRunner({ graphql: { [opName]: (vars) => json | json[] /* by cursor */ }, rest: { [pathPrefix]: json } , fail?: { [op]: 'rate-limit'|'timeout'|'auth' } })`. It counts calls the same way as the real runner, so budget/scheduler tests can assert that `max 10` → only priority 0–4 fetchers run and `meta.skipped` lists the rest. Also expose it via `--gh-fixtures <dir>`, loading `<dir>/<Op>.page<N>.json`.
- **Runner unit tests:** replace `spawn` through a small injectable `spawnFn` param. Cases: ENOENT → not-installed; exit 4 → not-authenticated; stdout JSON with exit 1 + `rate limit` → GhRateLimitError; partial GraphQL errors → data + warnings; timeout → one retry.
- **Text util tests:** typos (word boundaries, ignores code spans/URLs), profanity masking, `classifyCommitMessage` table tests, `sanitizeQuote` (redacts `ghp_…`, truncates at 140, strips `<!-- -->`), and a `redactSecrets` test that keeps `aggregateSecrets` behaviour unchanged.

---

## 7. Task breakdown for parallel subagents

**T0, the contract (do first, about 30 min, one agent or the coordinator).** Everything else depends only on this.
- `packages/cli/src/github/types.ts`: dataset types, `GhRunner`, `DetectorDef`, `DetectorContext`.
- `packages/cli/src/analytics/models.ts`: `Receipt`, `ShameItem`, `GitHubShameId`, `GitHubStats`, `Stats.github?`, `meta.sources`.
- `packages/web/src/api/types.ts`: mirror.
- `packages/cli/src/analytics/text/*.ts`: exported signatures with stub bodies.
- `packages/cli/package.json` + `tsconfig.json`: tsx, test script, excludes.
- Coordinate `Receipt` and `meta.sources.claude` with the Claude planner's T0.

Then in parallel:

| Task | Files | Depends on | Output / acceptance |
|---|---|---|---|
| **T1 Runner** | `github/runner/{runner,errors,budget,semaphore,cache,fixtureRunner}.ts`, `runner.test.ts` | T0 | `createGhRunner`, `detectGh`, `createFixtureRunner`; error classification and retry tests pass |
| **T2 GraphQL fetchers** | `github/queries.ts`, `github/fetch/{index,profile,counts,authoredPrs,reviewedPrs,openLists,issues,comments}.ts`, `github/normalize.ts`, `github/range.ts`, raw GraphQL fixtures + `normalize.test.ts`, `fetch.test.ts` | T0 (uses the `GhRunner` interface; T1 only needed for end-to-end) | `fetchDataset(runner, ctx, {maxCalls, deep}) → {dataset, meta}`; priority/budget scheduler tests with the fixture runner |
| **T3 Commits + REST fallback** | `github/fetch/{commits,restFallback}.ts`, REST fixtures, tests | T0 | Quarterly-window commit sampler producing `GhCommit` with `localHour` from the offset; fallback produces a dataset with nulls where unavailable |
| **T4 Shared text utils** | `analytics/text/{typos,profanity,tone,commitMsg,sanitize}.ts`, export `redactSecrets` in `aggregates/secrets.ts`, tests | T0 | Pure functions plus tests. **Shared with the Claude source; give this to one agent only.** |
| **T5 Detectors A (PR/review)** | `github/detectors/{reviews,prs}.ts`, `__fixtures__/factories.ts` (owner of factories), tests | T0, T4 signatures | Detectors per the 2.4 table rows for reviews/prs |
| **T6 Detectors B (repos/text/issues/shell)** | `github/detectors/{repos,text,issues,shell}.ts`, tests | T0, T4, T5's factories (or its own local helpers) | Remaining rows, including shell-fallback commit messages |
| **T7 Aggregate + assembly** | `github/aggregate.ts`, `github/detectors/registry.ts`, `github/score.ts`, `github/highlights.ts`, `github/index.ts` (`collectGitHubStats`, `buildGitHubStats`), `__fixtures__/dataset.sample.json`, e2e test, update `packages/web/public/stats.json` with a sample `github` block | T0 (imports detectors by name; stubs are fine until T5/T6 land) | `buildGitHubStats(dataset, ctx, {redactPrivate})` produces a schema-valid `GitHubStats`; redaction applied here centrally |
| **T8 Shell signals** | `github/shellSignals.ts`, test | T0 | `buildShellSignals(events, range) → GhShellSignals` |
| **T9 CLI wiring + docs** | `src/index.ts`, `src/cli.ts`, `src/util/paths.ts` (non-throwing detection), `analytics/index.ts` (empty-events safety, `meta.sources`), README/CLAUDE.md flag docs | T0; runs with stub `collectGitHubStats` until T7 | Parallel source collection; history optional; progress lines; `--json` privacy note; `pnpm build` passes |

**Sequencing:** T0, then {T1, T2, T3, T4, T8, T9} in parallel, then {T5, T6} once T4's signatures exist (their bodies can land later), then T7 integrates. Last, a smoke check: `pnpm cli -- --gh-fixtures packages/cli/src/github/__fixtures__/graphql --json /tmp/out.json` validates the full pipeline offline. A real `gh` run belongs on the user's machine; GraphQL is blocked in this sandbox.

### Critical files for implementation
- /home/user/terminal-wrapped/packages/cli/src/analytics/models.ts
- /home/user/terminal-wrapped/packages/cli/src/cli.ts
- /home/user/terminal-wrapped/packages/cli/src/index.ts
- /home/user/terminal-wrapped/packages/cli/src/analytics/aggregates/secrets.ts
- /home/user/terminal-wrapped/packages/web/src/api/types.ts
- /home/user/terminal-wrapped/packages/web/public/stats.json
- /home/user/terminal-wrapped/packages/cli/src/analytics/index.ts
