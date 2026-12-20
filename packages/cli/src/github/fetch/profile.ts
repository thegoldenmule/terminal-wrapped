/** Profile op: user + contributionsCollection + repos page 1; Repos op for extra (older) pages. */
import { normContributionsGql, normRepoGql } from '../normalize';
import { PROFILE_QUERY, REPOS_QUERY } from '../queries';
import { endOfDay } from '../range';
import { addWarnings, fmtN, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface ProfileState {
  reposCursor: string | null;
  reposHasNext: boolean;
  reposTotal?: number;
}

/** Day-granular contribution window: local midnight .. end of the last local day. */
export function profileVars(ctx: Pick<FetchCtx, 'login' | 'range'>): Record<string, unknown> {
  return {
    login: ctx.login,
    from: ctx.range.from.toISOString(),
    to: endOfDay(ctx.range.to).toISOString(),
    after: null,
  };
}

export function createProfileFetcher(ctx: FetchCtx, state: ProfileState): Fetcher {
  return makeSingleFetcher({
    id: 'profile',
    label: 'profile',
    priority: 1,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<any>('Profile', PROFILE_QUERY, profileVars(ctx));
      addWarnings(ctx, warnings);
      const u = data?.user;
      if (!u) throw new Error(`GitHub user ${ctx.login} not found`);
      ctx.ds.contributions = normContributionsGql(u.contributionsCollection);
      const conn = u.repositories;
      if (conn) {
        ctx.ds.repos = (conn.nodes ?? []).filter(Boolean).map(normRepoGql);
        state.reposCursor = conn.pageInfo?.endCursor ?? null;
        state.reposHasNext = !!conn.pageInfo?.hasNextPage && !!state.reposCursor;
        state.reposTotal = conn.totalCount;
      }
    },
  });
}

/**
 * Extra repository pages, from the Profile cursor. Repos are ordered by last push, so these hold
 * the oldest repos: breadth, not depth. Max 2 calls.
 */
export function createReposFetcher(ctx: FetchCtx, state: ProfileState): Fetcher {
  const MAX = 2;
  const f: Fetcher = {
    id: 'repos',
    priority: 3,
    minCalls: 0,
    maxCalls: MAX,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (!state.reposHasNext || f.calls >= MAX) {
        f.done = true;
        return;
      }
      f.calls++;
      const { data, warnings } = await ctx.runner.graphql<any>('Repos', REPOS_QUERY, { login: ctx.login, after: state.reposCursor });
      addWarnings(ctx, warnings);
      f.ok = true;
      f.failed = false;
      const conn = data?.user?.repositories;
      const items = (conn?.nodes ?? []).filter(Boolean).map(normRepoGql);
      const seen = new Set(items.map((r: { name: string }) => r.name));
      ctx.ds.repos = [...(ctx.ds.repos ?? []).filter((r) => !seen.has(r.name)), ...items];
      state.reposCursor = conn?.pageInfo?.endCursor ?? null;
      state.reposHasNext = !!conn?.pageInfo?.hasNextPage && !!state.reposCursor;
      if (!state.reposHasNext || f.calls >= MAX) f.done = true;
    },
    estimateRemaining() {
      if (f.done || !state.reposHasNext) return 0;
      const left = state.reposTotal !== undefined ? Math.ceil(Math.max(0, state.reposTotal - (ctx.ds.repos?.length ?? 0)) / 100) : MAX;
      return Math.max(0, Math.min(Math.max(1, left), MAX - f.calls));
    },
    breadthRemaining: () => f.estimateRemaining(),
    progress: () => (f.ok ? `repos ${fmtN(ctx.ds.repos?.length ?? 0)} ✓` : 'repos –'),
  };
  return f;
}
