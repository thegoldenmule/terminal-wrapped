/**
 * Regenerates the JSON fixtures from sampleDataset.ts:
 *   dataset.sample.json, graphql/<Op>.page<N>.json, graphql/AuthoredPrs.nodes.json (searchable),
 *   graphql/now.json, graphql/months.json (the per-month year the sample is cut from, so fixture
 *   answers respect --since/--until), rest/user.json and rest/searchCommits.nodes.json (searchable)
 *
 *   cd packages/cli && npx tsx src/github/__fixtures__/generate.ts
 *
 * The GraphQL pages are hand-shaped to match queries.ts (an "inverse normalize"). A maintainer can
 * replace them with real redacted captures (`gh api graphql --input q.json`) at any time.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { GhComment, GhCommit, GhContributions, GhIssue, GhPullRequest, GhRepo, GitHubDataset } from '../types';
import { buildSampleDataset, NOW } from './sampleDataset';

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
    // totalCount ignores itemTypes (it counts every timeline event); only filteredCount is real.
    forcePushes: { filteredCount: pr.forcePushes ?? 0, totalCount: (pr.forcePushes ?? 0) * 9 + 31 },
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
    openIssues: { totalCount: r.openIssues },
    openPrs: { totalCount: r.openPrs },
  };
}

function contributionsNode(c: GhContributions): any {
  const weeks: any[] = [];
  for (let i = 0; i < c.calendar.length; i += 7) {
    weeks.push({ contributionDays: c.calendar.slice(i, i + 7).map((d) => ({ date: d.date, weekday: d.weekday, contributionCount: d.count })) });
  }
  return {
    totalCommitContributions: c.commits,
    totalIssueContributions: c.issues,
    totalPullRequestContributions: c.prs,
    totalPullRequestReviewContributions: c.reviews,
    totalRepositoriesWithContributedCommits: c.reposWithCommits,
    totalRepositoryContributions: c.reposCreated,
    restrictedContributionsCount: c.restricted,
    contributionCalendar: { totalContributions: c.total, weeks },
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

  // sets the clock for --gh-fixtures runs
  w(gql, 'now.json', { now: NOW.toISOString() });

  const repos = ds.repos ?? [];
  const p1 = page(repos, 4, 1);
  w(gql, 'Profile.page1.json', {
    data: {
      rateLimit: rl(1),
      user: {
        login: ds.login,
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

  // Months and monthly PR counts: one alias per story month, oldest first.
  const months = ds.months ?? [];
  w(gql, 'MonthlyContributions.page1.json', {
    data: {
      rateLimit: rl(13),
      user: Object.fromEntries(
        months.map((m, i) => [
          `m${i}`,
          {
            totalCommitContributions: m.commits,
            restrictedContributionsCount: m.restricted,
            commitContributionsByRepository: m.topRepos.map((r) => ({
              contributions: { totalCount: r.commits },
              repository: { nameWithOwner: r.name, isPrivate: r.isPrivate },
            })),
          },
        ]),
      ),
    },
  });
  w(gql, 'MonthlyPrCounts.page1.json', {
    data: {
      rateLimit: rl(26),
      ...Object.fromEntries((ds.monthlyPrs ?? []).flatMap((m, i) => [[`o${i}`, { issueCount: m.opened }], [`g${i}`, { issueCount: m.merged }]])),
    },
  });

  // Authored PRs are searchable (filtered by created:A..B, paged by first); stale page files go.
  for (const f of readdirSync(gql)) if (/^AuthoredPrs\.page\d+\.json$/.test(f)) rmSync(join(gql, f));
  w(gql, 'AuthoredPrs.nodes.json', (ds.authoredPrs ?? []).map(authoredNode));

  const reviewed = ds.reviewedPrs ?? [];
  const reviewedPages = Math.max(1, Math.ceil(reviewed.length / 10));
  for (let n = 1; n <= reviewedPages; n++) {
    const pg = page(reviewed, 10, n);
    w(gql, `ReviewedPrs.page${n}.json`, {
      data: {
        rateLimit: rl(3),
        search: { issueCount: reviewed.length, pageInfo: pg.pageInfo, nodes: [...pg.slice.map((p) => reviewedNode(p, ds.login)), ...(n === 1 ? [{}] : [])] },
      },
    });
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

  w(rest, 'user.json', { login: ds.login });
  // Commits are searchable (author-date range, leading word, per_page/page); stale page files go.
  for (const f of existsSync(rest) ? readdirSync(rest) : []) if (/^searchCommits\.\d+\.json$/.test(f)) rmSync(join(rest, f));
  w(rest, 'searchCommits.nodes.json', (ds.commits ?? []).map(commitItem));
  if (existsSync(join(rest, 'searchCommits.totals.json'))) rmSync(join(rest, 'searchCommits.totals.json'));

  // The bigger year the sample is cut from, per month: period-aware fixture answers read it.
  const words = Object.entries(ds.commitWords ?? {}) as [string, number][];
  const perMonthWords = months.map(() => ({}) as Record<string, number>);
  const totalCommits = months.reduce((s, m) => s + m.commits, 0);
  for (const [word, n] of words) {
    // largest remainder: month shares of the year total, summing exactly to n
    const raw = months.map((m) => (totalCommits ? (n * m.commits) / totalCommits : 0));
    const out = raw.map(Math.floor);
    const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const short = n - out.reduce((s, x) => s + x, 0);
    for (let k = 0; k < short; k++) out[order[k % order.length][1]]++;
    out.forEach((c, i) => (perMonthWords[i][word] = c));
  }
  w(
    gql,
    'months.json',
    months.map((m, i) => ({
      from: m.from,
      to: m.to,
      commits: m.commits,
      restricted: m.restricted,
      opened: ds.monthlyPrs?.[i]?.opened ?? 0,
      merged: ds.monthlyPrs?.[i]?.merged ?? 0,
      topRepos: m.topRepos,
      words: perMonthWords[i],
    })),
  );
}

if (require.main === module) {
  generateFixtures();
  // eslint-disable-next-line no-console
  console.log(`fixtures written to ${OUT}`);
}
