/**
 * Diffs of the fixes that might be a loop (fixLoop.ts picks them). GraphQL has no per-commit file
 * list, so each one is a REST call: at most MAX_READS of them, cached like every other answer.
 */
import { editsOf, planReads } from '../fixLoop';
import { inRange } from '../range';
import { GhCallError } from '../runner/errors';
import type { CommitEdits } from '../types';
import type { Fetcher, FetchCtx } from './core';

export const MAX_READS = 40;

/** Runs after the lists are in. Sets ds.commitEdits; a commit that cannot be read confirms nothing. */
export function createFixLoopFetcher(ctx: FetchCtx): Fetcher {
  const commits = (ctx.ds.commits ?? []).filter((c) => inRange(c.authoredAt, ctx.range));
  const repoOf = new Map(commits.map((c) => [c.sha, c.repo.name]));
  const next = planReads(commits, MAX_READS);
  const edits: Record<string, CommitEdits> = {};
  let queue = next(edits);
  let inFlight = 0;
  let wake: (() => void)[] = [];

  const f: Fetcher = {
    id: 'fixLoop',
    priority: 12,
    minCalls: 0,
    maxCalls: MAX_READS,
    parallel: 4,
    calls: 0,
    done: !queue.length,
    failed: false,
    ok: false,
    async step() {
      // The next commits to read depend on every answer to the last ones.
      while (!queue.length && inFlight) await new Promise<void>((r) => wake.push(r));
      if (!queue.length && !f.done) queue = next(edits);
      const sha = queue.shift();
      if (!sha) {
        f.done = true;
        return;
      }
      f.calls++;
      inFlight++;
      try {
        edits[sha] = editsOf(await ctx.runner.rest(`repos/${repoOf.get(sha)}/commits/${sha}`));
        f.ok = true;
        ctx.ds.commitEdits = edits;
      } catch (e) {
        if (!(e instanceof GhCallError)) throw e;
        edits[sha] = { added: {}, removed: {} };
      } finally {
        inFlight--;
        const w = wake;
        wake = [];
        w.forEach((r) => r());
      }
    },
    estimateRemaining: () => (f.done ? 0 : Math.min(Math.max(1, queue.length), MAX_READS - f.calls)),
    progress: () => (f.ok ? `diffs ${f.calls} ✓` : 'diffs –'),
  };
  return f;
}
