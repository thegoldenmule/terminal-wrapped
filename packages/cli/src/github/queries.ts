/**
 * GraphQL operations (written against the public GitHub schema).
 *
 * Every operation declares only the variables it uses (GraphQL rejects unused variables)
 * and requests rateLimit where it is cheap. Fixtures are hand-shaped to match (see generate.ts).
 *
 * Force pushes: timelineItems(itemTypes:...).totalCount ignores itemTypes and counts every
 * event; only filteredCount honours the filter.
 */

export const REPO_FIELDS = /* GraphQL */ `
fragment RepoFields on Repository {
  nameWithOwner url isPrivate isArchived isFork pushedAt createdAt stargazerCount
  description primaryLanguage { name color }
  openIssues: issues(states: OPEN) { totalCount }
  openPrs: pullRequests(states: OPEN) { totalCount }
}`;

export const PR_CORE = /* GraphQL */ `
fragment PrCore on PullRequest {
  number title url state isDraft createdAt updatedAt mergedAt closedAt
  additions deletions changedFiles totalCommentsCount
  author { login __typename }
  mergedBy { login }
  repository { nameWithOwner isPrivate owner { login } primaryLanguage { name color } }
}`;

export const XREFS = /* GraphQL */ `
fragment Xrefs on PullRequest {
  xrefs: timelineItems(itemTypes: [CROSS_REFERENCED_EVENT], last: 10) {
    nodes {
      ... on CrossReferencedEvent {
        createdAt
        source { __typename ... on PullRequest { title url merged mergedAt author { login } } }
      }
    }
  }
}`;

const REPOS_CONNECTION = `
    repositories(first: 100, after: $after, ownerAffiliations: [OWNER], isFork: false,
                 orderBy: {field: PUSHED_AT, direction: DESC}) {
      totalCount pageInfo { hasNextPage endCursor } nodes { ...RepoFields }
    }`;

export const PROFILE_QUERY = /* GraphQL */ `
query Profile($login: String!, $from: DateTime!, $to: DateTime!, $after: String) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
    login
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalIssueContributions totalPullRequestContributions
      totalPullRequestReviewContributions totalRepositoriesWithContributedCommits
      totalRepositoryContributions restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date weekday contributionCount } } }
    }${REPOS_CONNECTION}
  }
}
${REPO_FIELDS}`;

export const REPOS_QUERY = /* GraphQL */ `
query Repos($login: String!, $after: String) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {${REPOS_CONNECTION}
  }
}
${REPO_FIELDS}`;

/** Aliased issueCount searches. Keys = GhCounts fields. */
export const COUNT_KEYS = [
  'prsOpened',
  'prsMerged',
  'prsClosedUnmerged',
  'prsReviewed',
  'issuesOpened',
  'issuesNotPlanned',
  'ignoredClosed',
  'pendingRequests',
] as const;
export type CountKey = (typeof COUNT_KEYS)[number];

export const COUNTS_QUERY = /* GraphQL */ `
query Counts(${COUNT_KEYS.map((k) => `$${k}: String!`).join(', ')}) {
  rateLimit { cost remaining resetAt }
${COUNT_KEYS.map((k) => `  ${k}: search(query: $${k}, type: ISSUE, first: 1) { issueCount }`).join('\n')}
}`;

export const AUTHORED_PRS_QUERY = /* GraphQL */ `
query AuthoredPrs($q: String!, $first: Int!, $after: String) {
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        ...PrCore ...Xrefs
        reviews(first: 50) { totalCount nodes { author { login __typename } state submittedAt comments { totalCount } } }
        commits(last: 1) { nodes { commit { oid statusCheckRollup { state } checkSuites(last: 12) { totalCount nodes { updatedAt checkRuns(first: 1) { totalCount } } } } } }
        forcePushes: timelineItems(itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT], first: 1) { filteredCount }
      }
    }
  }
}
${PR_CORE}
${XREFS}`;

export const REVIEWED_PRS_QUERY = /* GraphQL */ `
query ReviewedPrs($q: String!, $login: String!, $first: Int!, $after: String) {
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        ...PrCore ...Xrefs
        reviews(first: 1) { totalCount }
        myReviews: reviews(author: $login, first: 30) {
          nodes {
            state submittedAt body url commit { committedDate }
            comments(first: 10) { totalCount nodes { body createdAt url } }
          }
        }
        requests: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT, READY_FOR_REVIEW_EVENT], first: 15) {
          nodes {
            __typename
            ... on ReviewRequestedEvent { createdAt requestedReviewer { __typename ... on User { login } } }
            ... on ReadyForReviewEvent { createdAt }
          }
        }
      }
    }
  }
}
${PR_CORE}
${XREFS}`;

export const OPEN_LISTS_QUERY = /* GraphQL */ `
query OpenLists($qOpen: String!, $qPending: String!) {
  rateLimit { cost remaining resetAt }
  openAuthored: search(query: $qOpen, type: ISSUE, first: 100) {
    issueCount
    nodes { ... on PullRequest { ...PrCore } }
  }
  pending: search(query: $qPending, type: ISSUE, first: 100) {
    issueCount
    nodes {
      ... on PullRequest {
        ...PrCore
        requests: timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT], last: 5) {
          nodes { ... on ReviewRequestedEvent { createdAt requestedReviewer { __typename ... on User { login } } } }
        }
      }
    }
  }
}
${PR_CORE}`;

export const AUTHORED_ISSUES_QUERY = /* GraphQL */ `
query AuthoredIssues($q: String!, $after: String) {
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: 50, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes {
      ... on Issue {
        number title url state stateReason createdAt closedAt
        repository { nameWithOwner isPrivate owner { login } }
        comments(first: 20) { totalCount nodes { author { login __typename } createdAt } }
      }
    }
  }
}`;

export const MY_COMMENTS_QUERY = /* GraphQL */ `
query MyComments($login: String!, $after: String) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
    issueComments(first: 100, after: $after, orderBy: {field: UPDATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        body createdAt updatedAt url
        repository { nameWithOwner isPrivate owner { login } }
        issue { number title }
        pullRequest { number title }
      }
    }
  }
}`;

/** --gh-deep: review-thread replies + per-commit CI on your own PRs. */
export const AUTHORED_PR_THREADS_QUERY = /* GraphQL */ `
query AuthoredPrThreads($q: String!, $first: Int!, $after: String) {
  rateLimit { cost remaining resetAt }
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        url number title
        repository { nameWithOwner isPrivate owner { login } }
        reviewThreads(first: 30) {
          nodes { comments(first: 10) { nodes { author { login } body createdAt url } } }
        }
        commits(last: 20) { nodes { commit { statusCheckRollup { state } } } }
      }
    }
  }
}`;

/**
 * Per-month commit contributions (aliases m0..m{n-1}, oldest first). Built from the month count,
 * declaring only the variables used.
 */
export function monthlyContributionsQuery(n: number): string {
  const vars = Array.from({ length: n }, (_, i) => `$f${i}: DateTime!, $t${i}: DateTime!`).join(', ');
  const body = Array.from(
    { length: n },
    (_, i) => `    m${i}: contributionsCollection(from: $f${i}, to: $t${i}) {
      totalCommitContributions restrictedContributionsCount
      commitContributionsByRepository(maxRepositories: 5) {
        contributions { totalCount } repository { nameWithOwner isPrivate }
      }
    }`,
  ).join('\n');
  return `query MonthlyContributions($login: String!${n ? ', ' + vars : ''}) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
${body}
  }
}`;
}

/** Per-month PRs opened (o{i}) and merged (g{i}) as search issueCounts, oldest first. */
export function monthlyPrCountsQuery(n: number): string {
  const vars = Array.from({ length: n }, (_, i) => `$o${i}: String!, $g${i}: String!`).join(', ');
  const body = Array.from(
    { length: n },
    (_, i) =>
      `  o${i}: search(query: $o${i}, type: ISSUE, first: 1) { issueCount }\n  g${i}: search(query: $g${i}, type: ISSUE, first: 1) { issueCount }`,
  ).join('\n');
  return `query MonthlyPrCounts(${vars}) {
  rateLimit { cost remaining resetAt }
${body}
}`;
}

// ----------------------------------------------------------------------------
// Commits, from git history (see fetch/commitHistory.ts)
// ----------------------------------------------------------------------------

/** Repos that may hold your commits: the ones you own or can push to, newest push first, and public ones you contributed to. */
export const COMMIT_REPOS_QUERY = /* GraphQL */ `
query CommitRepos($login: String!, $from: DateTime!, $to: DateTime!, $after: String) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
    id
    contributionsCollection(from: $from, to: $to) {
      commitContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner } }
    }
    repositories(first: 100, after: $after, affiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER],
                 ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER], orderBy: {field: PUSHED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor } nodes { nameWithOwner pushedAt }
    }
  }
}`;

const times = (n: number, f: (i: number) => string, sep = '\n') => Array.from({ length: n }, (_, i) => f(i)).join(sep);

/** Per repo (r0..): the head commit, and how many commits in the window are yours and anyone's. */
export function commitCountsQuery(n: number): string {
  return `query CommitCounts($id: ID!, $since: GitTimestamp!, $until: GitTimestamp!, ${times(n, (i) => `$o${i}: String!, $n${i}: String!`, ', ')}) {
  rateLimit { cost remaining resetAt }
${times(
  n,
  (i) => `  r${i}: repository(owner: $o${i}, name: $n${i}) {
    isPrivate isFork
    defaultBranchRef { target { oid ... on Commit {
      all: history(first: 0, since: $since, until: $until) { totalCount }
      mine: history(first: 0, since: $since, until: $until, author: {id: $id}) { totalCount }
    } } }
  }`,
)}
}`;
}

/** One page (r0..) of your commits per task: repo o/n at head h, landed in s..u, after cursor a. */
export function commitHistoryQuery(n: number): string {
  return `query CommitHistory($id: ID!, $first: Int!, ${times(n, (i) => `$o${i}: String!, $n${i}: String!, $h${i}: GitObjectID!, $s${i}: GitTimestamp!, $u${i}: GitTimestamp!, $a${i}: String`, ', ')}) {
  rateLimit { cost remaining resetAt }
${times(
  n,
  (i) => `  r${i}: repository(owner: $o${i}, name: $n${i}) { object(oid: $h${i}) { ... on Commit {
    history(first: $first, after: $a${i}, since: $s${i}, until: $u${i}, author: {id: $id}) {
      pageInfo { hasNextPage endCursor }
      nodes { oid url message author { date } parents { totalCount } }
    }
  } } }`,
)}
}`;
}

/** Per repo (r0../p0..): who committed to the default branch and who else opened pull requests in the period. */
export function repoPeopleQuery(n: number): string {
  return `query RepoPeople($since: GitTimestamp!, $until: GitTimestamp!, ${times(n, (i) => `$o${i}: String!, $n${i}: String!, $a${i}: String, $q${i}: String!`, ', ')}) {
  rateLimit { cost remaining resetAt }
${times(
  n,
  (i) => `  r${i}: repository(owner: $o${i}, name: $n${i}) { defaultBranchRef { target { ... on Commit {
    history(first: 100, after: $a${i}, since: $since, until: $until) { pageInfo { hasNextPage endCursor } nodes { author { user { login } } } }
  } } } }
  p${i}: search(query: $q${i}, type: ISSUE, first: 50) { issueCount nodes { ... on PullRequest { author { login __typename } } } }`,
)}
}`;
}

/** Per merged pull request (r0..): every check run on its last commit, reruns included, and commit statuses. */
export function mergeChecksQuery(n: number): string {
  return `query MergeChecks(${times(n, (i) => `$o${i}: String!, $n${i}: String!, $p${i}: Int!`, ', ')}) {
  rateLimit { cost remaining resetAt }
${times(
  n,
  (i) => `  r${i}: repository(owner: $o${i}, name: $n${i}) { pullRequest(number: $p${i}) { commits(last: 1) { nodes { commit {
    status { contexts { state createdAt } }
    checkSuites(first: 30) { totalCount nodes { checkRuns(first: 60, filterBy: {checkType: ALL}) { totalCount nodes { name conclusion startedAt completedAt } } } }
  } } } } }`,
)}
}`;
}
