/** Profile op: user + contributionsCollection + repos page 1; Repos op for extra pages. */
import { normContributionsGql, normRepoGql } from '../normalize';
import { PROFILE_QUERY, REPOS_QUERY } from '../queries';
import type { GhRepo } from '../types';
import { addWarnings, fmtN, makePagedFetcher, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface ProfileState {
  reposCursor: string | null;
  reposHasNext: boolean;
  reposTotal?: number;
}

export function createProfileFetcher(ctx: FetchCtx, state: ProfileState): Fetcher {
  return makeSingleFetcher({
    id: 'profile',
    label: 'profile',
    priority: 1,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<any>('Profile', PROFILE_QUERY, {
        login: ctx.login,
        from: ctx.range.contribFrom.toISOString(),
        to: ctx.range.to.toISOString(),
        after: null,
      });
      addWarnings(ctx, warnings);
      const u = data?.user;
      if (!u) throw new Error(`GitHub user ${ctx.login} not found`);
      ctx.ds.name = u.name ?? undefined;
      ctx.ds.avatarUrl = u.avatarUrl ?? undefined;
      ctx.ds.accountCreatedAt = u.createdAt ?? undefined;
      ctx.ds.contributions = normContributionsGql(u.contributionsCollection);
      const conn = u.repositories;
      if (conn) {
        ctx.ds.repos = (conn.nodes ?? []).filter(Boolean).map(normRepoGql);
        state.reposCursor = conn.pageInfo?.endCursor ?? null;
        state.reposHasNext = !!conn.pageInfo?.hasNextPage;
        state.reposTotal = conn.totalCount;
      }
    },
  });
}

/** Extra repository pages (cap 300 repos). Starts from the Profile cursor. */
export function createReposFetcher(ctx: FetchCtx, state: ProfileState): Fetcher {
  let first = true;
  const f = makePagedFetcher<GhRepo>({
    id: 'repos',
    label: 'repos',
    priority: 9,
    minCalls: 0,
    maxCalls: 2,
    pageSize: 100,
    cap: 200,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('Repos', REPOS_QUERY, {
        login: ctx.login,
        after: first ? state.reposCursor : after,
      });
      first = false;
      addWarnings(ctx, warnings);
      const conn = data?.user?.repositories;
      return {
        items: (conn?.nodes ?? []).filter(Boolean).map(normRepoGql),
        hasNext: !!conn?.pageInfo?.hasNextPage,
        endCursor: conn?.pageInfo?.endCursor ?? null,
        total: state.reposTotal !== undefined ? Math.max(0, state.reposTotal - 100) : undefined,
      };
    },
    commit(items) {
      const base = (ctx.ds.repos ?? []).filter((r) => !items.some((i) => i.name === r.name));
      ctx.ds.repos = [...base, ...items];
    },
  });
  const est = f.estimateRemaining.bind(f);
  f.estimateRemaining = () => (state.reposHasNext ? est() : 0);
  const step = f.step.bind(f);
  f.step = async () => {
    if (!state.reposHasNext) {
      f.done = true;
      return;
    }
    await step();
  };
  f.progress = () => (f.ok ? `repos ${fmtN(ctx.ds.repos?.length ?? 0)} ✓` : 'repos –');
  return f;
}
