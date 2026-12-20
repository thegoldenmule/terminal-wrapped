/**
 * Regenerates the JSON fixtures from sampleDataset.ts:
 *   dataset.sample.json, graphql/<Op>.page<N>.json, rest/*.json
 *
 *   cd packages/cli && npx tsx src/github/__fixtures__/generate.ts
 *
 * The GraphQL pages are hand-shaped to match queries.ts (an "inverse normalize"). A maintainer can
 * replace them with real redacted captures (`gh api graphql --input q.json`) at any time.
 * github-stats.sample.json is written by the e2e test helper `writeStatsSample` (see bottom).
 */
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { GhComment, GhCommit, GhContributions, GhIssue, GhPullRequest, GhRepo, GitHubDataset } from '../types';
import { buildSampleDataset } from './sampleDataset';

/* eslint-disable @typescript-eslint/no-explicit-any */

const OUT = __dirname;

const repoRef = (pr: { repo: GhPullRequest['repo'] }) => ({
  nameWithOwner: pr.repo.name,
  isPrivate: pr.repo.isPrivate,
  owner: { login: pr.repo.owner },
  primaryLanguage: pr.repo.language ? { name: pr.repo.language, color: pr.repo.languageColor ?? null } : null,
});

function prCore(pr: GhPullRequest): any {
  return {
    number: pr.number,
    title: pr.title,
    url: pr.url,
    state: pr.state,
    isDraft: pr.isDraft,
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt ?? pr.mergedAt ?? pr.closedAt ?? pr.createdAt,
    mergedAt: pr.mergedAt ?? null,
    closedAt: pr.closedAt ?? pr.mergedAt ?? null,
    additions: pr.additions,
    deletions: pr.deletions,
    changedFiles: pr.changedFiles,
    totalCommentsCount: pr.totalComments,
    author: { login: pr.author, __typename: pr.authorIsBot ? 'Bot' : 'User' },
    mergedBy: pr.mergedBy ? { login: pr.mergedBy } : null,
    repository: repoRef(pr),
  };
}

function xrefs(pr: GhPullRequest): any {
  const nodes: any[] = [
    // noise: an unrelated mention that must not count as a revert
    { createdAt: pr.createdAt, source: { __typename: 'Issue' } },
  ];
  for (const r of pr.revertedBy ?? []) {
    nodes.push({
      createdAt: r.mergedAt ?? pr.createdAt,
      source: { __typename: 'PullRequest', title: r.title, url: r.url, merged: true, mergedAt: r.mergedAt ?? null, author: r.author ? { login: r.author } : null },
    });
  }
  return { nodes };
}

function authoredNode(pr: GhPullRequest): any {
  return {
    ...prCore(pr),
    xrefs: xrefs(pr),
    reviews: {
      totalCount: pr.reviewCount,
      nodes: pr.reviews.map((r) => ({ author: { login: r.author, __typename: 'User' }, state: r.state, submittedAt: r.submittedAt, comments: { totalCount: r.inlineComments } })),
    },
    commits: { nodes: [{ commit: { oid: 'f'.repeat(40), statusCheckRollup: pr.headCheckState ? { state: pr.headCheckState } : null } }] },
    forcePushes: { totalCount: pr.forcePushes ?? 0 },
  };
}

function requestNodes(pr: GhPullRequest): any[] {
  const nodes: any[] = [];
  for (const [login, at] of Object.entries(pr.reviewRequestedAt ?? {})) {
    nodes.push({ __typename: 'ReviewRequestedEvent', createdAt: at, requestedReviewer: { __typename: 'User', login } });
  }
  if (pr.readyForReviewAt) nodes.push({ __typename: 'ReadyForReviewEvent', createdAt: pr.readyForReviewAt });
  return nodes;
}

function reviewedNode(pr: GhPullRequest, login: string): any {
  return {
    ...prCore(pr),
    xrefs: xrefs(pr),
    reviews: { totalCount: pr.reviewCount },
    myReviews: {
      nodes: pr.reviews
        .filter((r) => r.author === login)
        .map((r) => ({
          state: r.state,
          submittedAt: r.submittedAt,
          body: r.body ?? '',
          url: r.url ?? `${pr.url}#pullrequestreview-${pr.number}`,
          commit: r.commitDate ? { committedDate: r.commitDate } : null,
          comments: { totalCount: r.inlineComments, nodes: (r.comments ?? []).map((c) => ({ body: c.body, createdAt: c.createdAt, url: c.url })) },
        })),
    },
    requests: { nodes: requestNodes(pr) },
  };
}

function repoNode(r: GhRepo): any {
  return {
    nameWithOwner: r.name,
    url: r.url,
    isPrivate: r.isPrivate,
    isArchived: r.isArchived,
    isFork: r.isFork,
    pushedAt: r.pushedAt,
    createdAt: r.createdAt,
    stargazerCount: r.stars,
    description: r.description ?? null,
    primaryLanguage: r.language ? { name: r.language, color: r.languageColor ?? null } : null,
    languages: { edges: r.languages.map((l) => ({ size: l.bytes, node: { name: l.name, color: l.color ?? null } })) },
    openIssues: { totalCount: r.openIssues },
    openPrs: { totalCount: r.openPrs },
  };
}

function contributionsNode(c: GhContributions): any {
  const weeks: any[] = [];
  for (let i = 0; i < c.calendar.length; i += 7) {
    weeks.push({ contributionDays: c.calendar.slice(i, i + 7).map((d) => ({ date: d.date, weekday: d.weekday, contributionCount: d.count })) });
  }
  const repo = (r: GhContributions['byRepo'][number]) => ({
    nameWithOwner: r.name,
    url: r.url,
    isPrivate: r.isPrivate,
    primaryLanguage: r.language ? { name: r.language, color: r.languageColor ?? null } : null,
  });
  return {
    totalCommitContributions: c.commits,
    totalIssueContributions: c.issues,
    totalPullRequestContributions: c.prs,
    totalPullRequestReviewContributions: c.reviews,
    totalRepositoriesWithContributedCommits: c.reposWithCommits,
    totalRepositoryContributions: c.reposCreated,
    restrictedContributionsCount: c.restricted,
    contributionCalendar: { totalContributions: c.total, weeks },
    commitContributionsByRepository: c.byRepo.filter((r) => r.commits).map((r) => ({ contributions: { totalCount: r.commits }, repository: repo(r) })),
    pullRequestContributionsByRepository: c.byRepo.filter((r) => r.prs).map((r) => ({ contributions: { totalCount: r.prs }, repository: repo(r) })),
    pullRequestReviewContributionsByRepository: c.byRepo.filter((r) => r.reviews).map((r) => ({ contributions: { totalCount: r.reviews }, repository: repo(r) })),
  };
}

function issueNode(i: GhIssue): any {
  return {
    number: i.number,
    title: i.title,
    url: i.url,
    state: i.state,
    stateReason: i.stateReason ?? null,
    createdAt: i.createdAt,
    closedAt: i.closedAt ?? null,
    repository: repoRef(i),
    comments: { totalCount: i.commentCount, nodes: i.comments.map((c) => ({ author: { login: c.author }, createdAt: c.createdAt })) },
  };
}

function commentNode(c: GhComment): any {
  return {
    body: c.body,
    createdAt: c.createdAt,
    updatedAt: c.createdAt,
    url: c.url,
    repository: repoRef(c),
    issue: { number: c.number, title: c.title },
    pullRequest: c.isPr ? { number: c.number, title: c.title } : null,
  };
}

function commitItem(c: GhCommit): any {
  return {
    sha: c.sha,
    html_url: c.url,
    commit: {
      author: { date: c.authoredAt, name: 'The Octocat', email: 'octocat@users.noreply.github.com' },
      committer: { date: c.authoredAt, name: 'GitHub', email: 'noreply@github.com' },
      message: c.message,
    },
    repository: { full_name: c.repo.name, private: c.repo.isPrivate, html_url: `https://github.com/${c.repo.name}`, owner: { login: c.repo.owner } },
  };
}

const rl = (cost = 1, remaining = 4900) => ({ cost, remaining, resetAt: '2026-12-20T13:00:00Z' });

function page<T>(items: T[], size: number, n: number) {
  const slice = items.slice((n - 1) * size, n * size);
  const hasNextPage = n * size < items.length;
  return { slice, pageInfo: { hasNextPage, endCursor: hasNextPage ? `cursor:${n + 1}` : null } };
}

export function generateFixtures(ds: GitHubDataset = buildSampleDataset(), outDir = OUT): void {
  const gql = join(outDir, 'graphql');
  const rest = join(outDir, 'rest');
  mkdirSync(gql, { recursive: true });
  mkdirSync(rest, { recursive: true });
  const w = (dir: string, name: string, body: unknown) => writeFileSync(join(dir, name), JSON.stringify(body, null, 2) + '\n');

  w(outDir, 'dataset.sample.json', ds);

  const repos = ds.repos ?? [];
  const p1 = page(repos, 4, 1);
  w(gql, 'Profile.page1.json', {
    data: {
      rateLimit: rl(1),
      user: {
        login: ds.login,
        name: ds.name ?? null,
        avatarUrl: ds.avatarUrl ?? null,
        createdAt: ds.accountCreatedAt ?? null,
        contributionsCollection: contributionsNode(ds.contributions!),
        repositories: { totalCount: repos.length, pageInfo: p1.pageInfo, nodes: p1.slice.map(repoNode) },
      },
    },
  });
  const p2 = page(repos, 4, 2);
  w(gql, 'Repos.page2.json', {
    data: { rateLimit: rl(1), user: { repositories: { totalCount: repos.length, pageInfo: p2.pageInfo, nodes: p2.slice.map(repoNode) } } },
  });

  const counts = ds.counts!;
  w(gql, 'Counts.page1.json', {
    data: { rateLimit: rl(9), ...Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, { issueCount: v }])) },
  });

  for (const [op, list, mk, size] of [
    ['AuthoredPrs', ds.authoredPrs ?? [], (p: GhPullRequest) => authoredNode(p), 10],
    ['ReviewedPrs', ds.reviewedPrs ?? [], (p: GhPullRequest) => reviewedNode(p, ds.login), 10],
  ] as const) {
    const pages = Math.max(1, Math.ceil(list.length / size));
    for (let n = 1; n <= pages; n++) {
      const pg = page(list as GhPullRequest[], size, n);
      w(gql, `${op}.page${n}.json`, {
        data: { rateLimit: rl(3), search: { issueCount: list.length, pageInfo: pg.pageInfo, nodes: [...pg.slice.map((p) => mk(p)), ...(n === 1 ? [{}] : [])] } },
      });
    }
  }

  w(gql, 'OpenLists.page1.json', {
    data: {
      rateLimit: rl(2),
      openAuthored: { issueCount: ds.openAuthoredPrs?.length ?? 0, nodes: (ds.openAuthoredPrs ?? []).map(prCore) },
      pending: {
        issueCount: ds.pendingReviewRequests?.length ?? 0,
        nodes: (ds.pendingReviewRequests ?? []).map((p) => ({ ...prCore(p), requests: { nodes: requestNodes(p) } })),
      },
    },
  });

  w(gql, 'AuthoredIssues.page1.json', {
    data: { rateLimit: rl(1), search: { issueCount: ds.issues?.length ?? 0, pageInfo: { hasNextPage: false, endCursor: null }, nodes: (ds.issues ?? []).map(issueNode) } },
  });

  // Partial success: one comment node is hidden behind SAML SSO -> errors[] + data.
  w(gql, 'MyComments.page1.json', {
    data: {
      rateLimit: rl(1),
      user: {
        issueComments: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [...(ds.comments ?? []).filter((c) => c.kind === 'issue').map(commentNode), null],
        },
      },
    },
    errors: [
      {
        type: 'FORBIDDEN',
        path: ['user', 'issueComments', 'nodes', 5],
        message: "Resource protected by organization SAML enforcement. You must grant your OAuth token access to this organization.",
      },
    ],
  });

  w(rest, 'user.json', { login: ds.login, name: ds.name ?? null, avatar_url: ds.avatarUrl ?? null, created_at: ds.accountCreatedAt ?? null });
  const commits = ds.commits ?? [];
  const q = Math.ceil(commits.length / 4);
  for (let i = 0; i < 4; i++) {
    const items = commits.slice(i * q, (i + 1) * q).map(commitItem);
    w(rest, `searchCommits.${i + 1}.json`, { total_count: Math.round((ds.totalsReported?.commits ?? commits.length) / 4), incomplete_results: false, items });
  }
}

if (require.main === module) {
  generateFixtures();
  // eslint-disable-next-line no-console
  console.log(`fixtures written to ${OUT}`);
}
