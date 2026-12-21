/**
 * MergeChecks op: were the checks red when it was merged? GitHub only reports how a commit's checks
 * stand now, so a run that failed after the merge, or a rerun that passed, rewrites the past. Asked
 * only for merged pull requests whose checks changed after the merge.
 */
import { redAt } from '../normalize';
import { mergeChecksQuery } from '../queries';
import type { GhPullRequest } from '../types';
import { addWarnings, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Pull requests per call. */
export const CHECKS_BATCH = 15;

export function createMergeChecksFetcher(ctx: FetchCtx, prs: GhPullRequest[]): Fetcher {
  const queue = prs.filter((p) => p.checksMovedAfterMerge && p.mergedAt);
  const want = queue.length;
  let settled = 0;
  const f: Fetcher = {
    id: 'mergeChecks',
    priority: 10,
    minCalls: 0,
    maxCalls: 30,
    parallel: 3,
    calls: 0,
    done: !want,
    failed: false,
    ok: false,
    async step() {
      const batch = queue.splice(0, CHECKS_BATCH);
      if (!batch.length || f.calls >= f.maxCalls) {
        f.done = true;
        return;
      }
      f.calls++;
      const vars: Record<string, unknown> = {};
      batch.forEach((pr, i) => {
        const [owner, name] = pr.repo.name.split('/');
        Object.assign(vars, { [`o${i}`]: owner, [`n${i}`]: name, [`p${i}`]: pr.number });
      });
      const { data, warnings } = await ctx.runner.graphql<any>('MergeChecks', mergeChecksQuery(batch.length), vars);
      addWarnings(ctx, warnings);
      batch.forEach((pr, i) => {
        const nodes = data?.[`r${i}`]?.pullRequest?.commits?.nodes ?? [];
        const red = redAt(nodes[nodes.length - 1]?.commit, pr.mergedAt!);
        if (red === undefined) return;
        pr.redAtMerge = red;
        settled++;
      });
      f.ok = true;
      if (!queue.length) f.done = true;
    },
    estimateRemaining: () => (f.done ? 0 : Math.min(Math.ceil(queue.length / CHECKS_BATCH), f.maxCalls - f.calls)),
    progress: () => (f.ok ? `checks at merge ${settled}/${want} ✓` : 'checks at merge –'),
  };
  return f;
}
