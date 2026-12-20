/**
 * fetchDataset: priority/budget scheduler.
 *
 * Profile runs first (it decides GraphQL vs REST mode). Pass 1 then runs every fetcher's
 * minCalls in priority order (concurrently, through the runner's semaphore); fetchers whose
 * minimum doesn't fit the remaining budget are skipped. Pass 2 hands the leftover budget to
 * fetchers that still have pages, allocated in priority order. A rate limit anywhere aborts
 * both passes and marks the result partial.
 */
import type { Logger } from '../../util/logger';
import type { GhRange } from '../range';
import { GhBudgetExhausted, GhRateLimitError, GhUnavailableError } from '../runner/errors';
import type { GhRunner, GitHubDataset } from '../types';
import { createAuthoredPrsFetcher } from './authoredPrs';
import { createCommentsFetcher } from './comments';
import { createCommitsFetcher } from './commits';
import type { Fetcher, FetchCtx } from './core';
import { createCountsFetcher } from './counts';
import { createIssuesFetcher } from './issues';
import { createOpenListsFetcher } from './openLists';
import { createProfileFetcher, createReposFetcher, type ProfileState } from './profile';
import { createRestFetchers, resolveRestPrivacy } from './restFallback';
import { createReviewedPrsFetcher } from './reviewedPrs';
import { createThreadsFetcher } from './threads';

export interface FetchOptions {
  login: string;
  viewer: string;
  range: GhRange;
  deep: boolean;
  logger: Logger;
  /** profile info from `gh api user`, used when GraphQL is unavailable */
  viewerProfile?: { name?: string; avatarUrl?: string; createdAt?: string };
}

export interface FetchResult {
  dataset: GitHubDataset;
  source: 'graphql' | 'rest' | 'fixtures';
  partial: boolean;
  skipped: string[];
  warnings: string[];
  /** "profile ✓  counts ✓  reviews 200/312 ✓ ..." */
  progress: string;
}

export function emptyDataset(login: string): GitHubDataset {
  return {
    login,
    contributions: null,
    repos: null,
    counts: null,
    authoredPrs: null,
    reviewedPrs: null,
    openAuthoredPrs: null,
    pendingReviewRequests: null,
    issues: null,
    comments: null,
    commits: null,
    shell: null,
  };
}

interface RunState {
  aborted: boolean;
  partial: boolean;
  budgetGone: boolean;
  skipped: string[];
  warnings: string[];
  steps: number;
}

function handleError(f: Fetcher, e: unknown, st: RunState, logger: Logger): void {
  if (e instanceof GhBudgetExhausted) {
    st.budgetGone = true;
    return;
  }
  if (e instanceof GhRateLimitError) {
    st.aborted = true;
    st.partial = true;
    if (!st.warnings.includes('rate limited: results are partial')) st.warnings.push('rate limited: results are partial');
    logger.verbose(`GitHub: ${f.id} hit a rate limit; stopping`);
    return;
  }
  if (e instanceof GhUnavailableError) {
    st.aborted = true;
    st.partial = true;
    st.warnings.push(`${f.id}: ${e.message}`);
    return;
  }
  f.failed = true;
  f.done = true;
  const msg = `${f.id}: ${(e as Error)?.message ?? String(e)}`.slice(0, 240);
  if (!st.warnings.includes(msg)) st.warnings.push(msg);
  logger.verbose(`GitHub: ${msg}`);
}

async function runSteps(f: Fetcher, n: number, st: RunState, logger: Logger): Promise<void> {
  for (let i = 0; i < n; i++) {
    if (st.aborted || st.budgetGone || f.done || f.failed) return;
    try {
      await f.step();
      st.steps++;
    } catch (e) {
      handleError(f, e, st, logger);
      return;
    }
  }
}

export async function runPasses(fetchers: Fetcher[], runner: GhRunner, st: RunState, logger: Logger): Promise<void> {
  const sorted = [...fetchers].sort((a, b) => a.priority - b.priority);
  const skipped = new Set<string>();

  // Pass 1: minimums, greedy by priority.
  let reserved = 0;
  const pass1: Fetcher[] = [];
  for (const f of sorted) {
    if (f.minCalls === 0) continue;
    if (runner.budget.remaining() - reserved >= f.minCalls) {
      reserved += f.minCalls;
      pass1.push(f);
    } else {
      skipped.add(f.id);
    }
  }
  await Promise.all(pass1.map((f) => runSteps(f, f.minCalls, st, logger)));

  // Pass 2: leftover budget to fetchers with more pages, allocated in priority order.
  for (let round = 0; round < 50; round++) {
    if (st.aborted || st.budgetGone) break;
    let left = runner.budget.remaining();
    if (left <= 0) break;
    const jobs: Promise<void>[] = [];
    for (const f of sorted) {
      if (skipped.has(f.id) || f.done || f.failed) continue;
      const alloc = Math.min(f.estimateRemaining(), left);
      if (alloc <= 0) continue;
      left -= alloc;
      jobs.push(runSteps(f, alloc, st, logger));
    }
    if (!jobs.length) break;
    const before = st.steps;
    await Promise.all(jobs);
    if (st.steps === before) break;
  }

  for (const f of sorted) {
    if (!f.ok && !f.failed && (skipped.has(f.id) || f.estimateRemaining() > 0 || f.minCalls > 0)) skipped.add(f.id);
  }
  for (const id of skipped) if (!st.skipped.includes(id)) st.skipped.push(id);
}

export async function fetchDataset(runner: GhRunner, opts: FetchOptions): Promise<FetchResult> {
  const ds = emptyDataset(opts.login);
  const st: RunState = { aborted: false, partial: false, budgetGone: false, skipped: [], warnings: [], steps: 0 };
  const ctx: FetchCtx = {
    runner,
    login: opts.login,
    viewer: opts.viewer,
    range: opts.range,
    deep: opts.deep,
    logger: opts.logger,
    ds,
    warnings: st.warnings,
  };
  const fixtures = runner.kind === 'fixtures';
  let mode: 'graphql' | 'rest' = 'graphql';

  const profileState: ProfileState = { reposCursor: null, reposHasNext: false };
  const profile = createProfileFetcher(ctx, profileState);
  try {
    await profile.step();
    st.steps++;
  } catch (e) {
    if (e instanceof GhRateLimitError || e instanceof GhUnavailableError || e instanceof GhBudgetExhausted) {
      handleError(profile, e, st, opts.logger);
      if (e instanceof GhBudgetExhausted) st.skipped.push('profile');
      return finish();
    }
    mode = 'rest';
    profile.failed = true;
    const why = ((e as Error)?.message ?? String(e)).split('\n')[0].slice(0, 160);
    st.warnings.push(`GraphQL unavailable (${why}); used REST fallback`);
    opts.logger.verbose(`GitHub: GraphQL Profile failed (${why}); falling back to REST`);
  }

  // Low remaining API quota: shrink our budget so we don't burn the user's hourly limit.
  const rl = runner.lastRateLimit;
  if (rl && typeof rl.remaining === 'number' && rl.remaining < 200) {
    runner.budget.shrinkTo(Math.min(runner.budget.max, Math.floor(rl.remaining / 5)));
    st.warnings.push(`low GitHub API quota (${rl.remaining} left); budget reduced`);
  }

  let fetchers: Fetcher[];
  const finalizers: (() => void)[] = [];
  if (mode === 'graphql') {
    fetchers = [
      createCountsFetcher(ctx),
      createReviewedPrsFetcher(ctx),
      createAuthoredPrsFetcher(ctx),
      createOpenListsFetcher(ctx),
      createCommitsFetcher(ctx),
      createIssuesFetcher(ctx),
      createCommentsFetcher(ctx),
      createReposFetcher(ctx, profileState),
    ];
    if (opts.deep) {
      const threads = createThreadsFetcher(ctx);
      fetchers.push(threads);
      finalizers.push(() => threads.finalize());
    }
  } else {
    if (opts.viewerProfile && opts.login.toLowerCase() === opts.viewer.toLowerCase()) {
      ds.name = opts.viewerProfile.name;
      ds.avatarUrl = opts.viewerProfile.avatarUrl;
      ds.accountCreatedAt = opts.viewerProfile.createdAt;
    }
    fetchers = createRestFetchers(ctx);
    finalizers.push(() => resolveRestPrivacy(ds));
  }

  await runPasses(fetchers, runner, st, opts.logger);
  for (const fin of finalizers) {
    try {
      fin();
    } catch (e) {
      st.warnings.push(`finalize: ${(e as Error).message}`);
    }
  }
  return finish([profile, ...fetchers]);

  function finish(all: Fetcher[] = [profile]): FetchResult {
    if (st.budgetGone) st.partial = st.partial || all.some((f) => !f.done && f.ok);
    const order = ['profile', 'repos', 'counts', 'reviewedPrs', 'authoredPrs', 'openLists', 'commits', 'issues', 'comments'];
    const shown = all
      .filter((f) => !(mode === 'rest' && f.id === 'profile'))
      .filter((f) => order.includes(f.id) || f.ok)
      .sort((a, b) => {
        const ia = order.indexOf(a.id);
        const ib = order.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
    return {
      dataset: ds,
      source: fixtures ? 'fixtures' : mode,
      partial: st.partial,
      skipped: st.skipped,
      warnings: st.warnings,
      progress: (mode === 'rest' ? 'REST fallback: ' : '') + shown.map((f) => f.progress()).join('  '),
    };
  }
}
