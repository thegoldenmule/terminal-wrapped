/**
 * fetchDataset: priority/budget scheduler.
 *
 * Profile runs first (it decides GraphQL vs REST mode). Pass 1 then runs every fetcher's
 * minCalls in priority order (concurrently, through the runner's semaphore); fetchers whose
 * minimum doesn't fit the remaining budget are skipped. Pass 2 (breadth) gives the leftover
 * budget, by priority, to calls that reach unread windows or the oldest repos. Pass 3 (depth)
 * gives what is left to fetchers that still have pages. A rate limit anywhere aborts every
 * pass and marks the result partial.
 */
import type { Coverage } from '../../analytics/models';
import type { Logger } from '../../util/logger';
import { groupWindows, periodMonths, sampleWindows, type GhRange } from '../range';
import { GhBudgetExhausted, GhRateLimitError, GhUnavailableError } from '../runner/errors';
import { mergedInRange, sharedRepos, unreviewedSelfMerges } from '../merges';
import type { GhRunner, GitHubDataset } from '../types';
import { createAuthoredPrsFetcher, createCarriedPrsFetcher } from './authoredPrs';
import { createCommentsFetcher } from './comments';
import { createCommitHistoryFetcher, type CommitHistoryState } from './commitHistory';
import type { Fetcher, FetchCtx } from './core';
import { createCountsFetcher } from './counts';
import { createMonthlyPrsFetcher, createMonthsFetcher } from './monthly';
import { createFixLoopFetcher } from './fixLoop';
import { createIssuesFetcher } from './issues';
import { createMergeChecksFetcher } from './mergeChecks';
import { createOpenListsFetcher } from './openLists';
import { createProfileFetcher, createReposFetcher, type ProfileState } from './profile';
import { createRestFetchers, resolveRestPrivacy } from './restFallback';
import { createRepoPeopleFetcher } from './repoPeople';
import { createReviewedPrsFetcher } from './reviewedPrs';
import { createThreadsFetcher } from './threads';

export interface FetchOptions {
  login: string;
  viewer: string;
  range: GhRange;
  deep: boolean;
  logger: Logger;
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

function unreadCoverage(): Coverage {
  return { read: 0, total: null, monthsRead: 0, monthsTotal: 0, complete: false };
}

export function emptyDataset(login: string): GitHubDataset {
  return {
    login,
    contributions: null,
    carriedPrs: [],
    carriedPrsComplete: true,
    repoPeople: null,
    repos: null,
    counts: null,
    authoredPrs: null,
    reviewedPrs: null,
    openAuthoredPrs: null,
    pendingReviewRequests: null,
    issues: null,
    comments: null,
    commits: null,
    commitEdits: null,
    shell: null,
    months: null,
    monthlyPrs: null,
    // fetchDataset fills coverage and reposComplete in finish().
    coverage: { prs: unreadCoverage(), commits: unreadCoverage(), reviews: unreadCoverage(), comments: unreadCoverage() },
    reposComplete: false,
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
  let left = n;
  const lane = async () => {
    while (left-- > 0) {
      if (st.aborted || st.budgetGone || f.done || f.failed) return;
      try {
        await f.step();
        st.steps++;
      } catch (e) {
        handleError(f, e, st, logger);
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, f.parallel ?? 1) }, lane));
}

/** Hand the remaining budget to fetchers in priority order, `want(f)` calls each, until nothing moves. */
async function allocate(
  sorted: Fetcher[],
  skipped: Set<string>,
  want: (f: Fetcher) => number,
  runner: GhRunner,
  st: RunState,
  logger: Logger,
): Promise<void> {
  for (let round = 0; round < 100; round++) {
    if (st.aborted || st.budgetGone) return;
    let left = runner.budget.remaining();
    if (left <= 0) return;
    const jobs: Promise<void>[] = [];
    for (const f of sorted) {
      if (skipped.has(f.id) || f.done || f.failed) continue;
      const alloc = Math.min(want(f), left);
      if (alloc <= 0) continue;
      left -= alloc;
      jobs.push(runSteps(f, alloc, st, logger));
    }
    if (!jobs.length) return;
    const before = st.steps;
    await Promise.all(jobs);
    if (st.steps === before) return;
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

  // Pass 2 (breadth): first pages for unread windows and the oldest repos.
  await allocate(sorted, skipped, (f) => f.breadthRemaining?.() ?? 0, runner, st, logger);
  // Pass 3 (depth): further pages, by priority.
  await allocate(sorted, skipped, (f) => f.estimateRemaining(), runner, st, logger);

  for (const f of sorted) {
    if (!f.ok && !f.failed && (skipped.has(f.id) || f.estimateRemaining() > 0 || f.minCalls > 0)) skipped.add(f.id);
  }
  for (const id of skipped) if (!st.skipped.includes(id)) st.skipped.push(id);
}

export async function fetchDataset(runner: GhRunner, opts: FetchOptions): Promise<FetchResult> {
  const ds = emptyDataset(opts.login);
  ds.carriedPrsComplete = false; // until they are read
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

  const months = periodMonths(opts.range);
  let fetchers: Fetcher[];
  const finalizers: (() => void)[] = [];
  const history: CommitHistoryState = { repos: [], since: '', until: '' };
  if (mode === 'graphql') {
    fetchers = [
      createCountsFetcher(ctx),
      createMonthsFetcher(ctx, months),
      createMonthlyPrsFetcher(ctx, months),
      createOpenListsFetcher(ctx),
      createReposFetcher(ctx, profileState),
      createAuthoredPrsFetcher(ctx),
      createCarriedPrsFetcher(ctx),
      createCommitHistoryFetcher(ctx, history),
      createReviewedPrsFetcher(ctx),
      createIssuesFetcher(ctx),
      createCommentsFetcher(ctx),
    ];
    if (opts.deep) {
      const threads = createThreadsFetcher(ctx);
      fetchers.push(threads);
      finalizers.push(() => threads.finalize());
    }
  } else {
    fetchers = createRestFetchers(ctx, groupWindows(sampleWindows(opts.range), 4), profileState);
    finalizers.push(() => resolveRestPrivacy(ds));
  }

  await runPasses(fetchers, runner, st, opts.logger);
  if (mode === 'graphql') {
    const who = { login: opts.login, from: opts.range.from, to: opts.range.to };
    const shared = sharedRepos(ds, who);
    const reposToAsk = [...new Set(unreviewedSelfMerges(ds, who).map((p) => p.repo.name))].filter((r) => !shared.has(r.toLowerCase()));
    // Questions the lists raise, so they can only be asked once the lists are in.
    const followUps = [createRepoPeopleFetcher(ctx, history, reposToAsk), createMergeChecksFetcher(ctx, mergedInRange(ds, who))];
    await runPasses(followUps, runner, st, opts.logger);
    fetchers.push(...followUps);
  }
  // Last: it can use up to MAX_READS calls, and only one offense needs them.
  const fixLoop = createFixLoopFetcher(ctx);
  await runPasses([fixLoop], runner, st, opts.logger);
  fetchers.push(fixLoop);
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
    // Coverage for the four sampled lists; incomplete coverage alone does not set `partial`.
    const monthsTotal = periodMonths(opts.range).length;
    const unread = (): Coverage => ({ read: 0, total: null, monthsRead: 0, monthsTotal, complete: false });
    const cov = (id: string): Coverage => all.find((f) => f.id === id)?.coverage?.() ?? unread();
    ds.coverage = { prs: cov('authoredPrs'), commits: cov('commits'), reviews: cov('reviewedPrs'), comments: cov('comments') };
    ds.reposComplete = ds.repos !== null && !profileState.reposHasNext;
    const order = ['profile', 'repos', 'counts', 'months', 'monthlyPrs', 'openLists', 'authoredPrs', 'commits', 'reviewedPrs', 'issues', 'comments'];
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
