/**
 * --gh-deep: AuthoredPrThreads op. Review-thread replies on your own PRs (for "good catch" concessions)
 * and per-commit CI rollups (true "pushed red" rate). Merged into the dataset in finalize().
 */
import { cleanText } from '../privacy';
import { normRepoRefGql } from '../normalize';
import { AUTHORED_PR_THREADS_QUERY } from '../queries';
import type { GhCheckState, GhComment } from '../types';
import { authoredQ } from './authoredPrs';
import { addWarnings, makePagedFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface ThreadInfo {
  url: string;
  states: GhCheckState[];
  comments: GhComment[];
}

export function createThreadsFetcher(ctx: FetchCtx): Fetcher & { finalize(): void } {
  const collected: ThreadInfo[] = [];
  const f = makePagedFetcher<ThreadInfo>({
    id: 'authoredPrThreads',
    label: 'threads',
    priority: 10,
    minCalls: 0,
    maxCalls: 8,
    pageSize: 25,
    cap: 200,
    async fetchPage(after) {
      const { data, warnings } = await ctx.runner.graphql<any>('AuthoredPrThreads', AUTHORED_PR_THREADS_QUERY, {
        q: authoredQ(ctx.login, ctx.range),
        first: 25,
        after,
      });
      addWarnings(ctx, warnings);
      const s = data?.search;
      const items: ThreadInfo[] = (s?.nodes ?? [])
        .filter((n: any) => n && n.url)
        .map((n: any) => {
          const repo = normRepoRefGql(n.repository);
          const comments: GhComment[] = [];
          for (const t of n.reviewThreads?.nodes ?? []) {
            for (const c of t?.comments?.nodes ?? []) {
              if (!c || c.author?.login !== ctx.login || typeof c.body !== 'string') continue;
              comments.push({
                body: cleanText(c.body),
                createdAt: c.createdAt ?? '',
                url: c.url ?? n.url,
                repo,
                number: n.number ?? 0,
                title: cleanText(n.title ?? ''),
                isPr: true,
                kind: 'thread',
              });
            }
          }
          const states = (n.commits?.nodes ?? [])
            .map((c: any) => c?.commit?.statusCheckRollup?.state)
            .filter((x: unknown): x is GhCheckState => typeof x === 'string');
          return { url: n.url, states, comments };
        });
      return {
        items,
        total: s?.issueCount,
        hasNext: !!s?.pageInfo?.hasNextPage,
        endCursor: s?.pageInfo?.endCursor ?? null,
      };
    },
    commit(items) {
      collected.length = 0;
      collected.push(...items);
    },
  });
  return Object.assign(f, {
    finalize() {
      if (!collected.length) return;
      const byUrl = new Map(collected.map((t) => [t.url, t]));
      for (const pr of ctx.ds.authoredPrs ?? []) {
        const t = byUrl.get(pr.url);
        if (t && t.states.length) pr.commitCheckStates = t.states;
      }
      const threadComments = collected.flatMap((t) => t.comments);
      ctx.ds.comments = [...(ctx.ds.comments ?? []).filter((c) => c.kind !== 'thread'), ...threadComments];
    },
  });
}
