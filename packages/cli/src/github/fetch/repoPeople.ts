/**
 * RepoPeople op: is anyone else in the repos where you merged your own work unreviewed? Your own
 * lists only show the people who touched your pull requests, so "nobody else was around" needs asking.
 */
import { isBotLogin } from '../normalize';
import { repoPeopleQuery } from '../queries';
import { qRange } from '../range';
import type { CommitHistoryState, CommitRepo } from './commitHistory';
import { addWarnings, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Repos per RepoPeople call. */
export const PEOPLE_BATCH = 10;
/** The usual pull request bots, so they don't crowd people out of the page read. */
const BOT_APPS = ['dependabot', 'renovate', 'github-actions'].map((b) => `-author:app/${b}`).join(' ');

/**
 * Whether anyone else opened a pull request or committed in the period, for the repos in `want`.
 * Runs after the lists are in. Sets ds.repoPeople: name (lowercased) -> true (someone else),
 * false (only you and bots); a repo that could not be settled is absent.
 */
export function createRepoPeopleFetcher(ctx: FetchCtx, state: CommitHistoryState, want: string[]): Fetcher {
  interface Job {
    name: string;
    repo?: CommitRepo;
    after: string | null;
  }
  const known = new Map(state.repos.map((r) => [r.ref.name.toLowerCase(), r]));
  const queue: Job[] = want.map((name) => ({ name, repo: known.get(name.toLowerCase()), after: null }));
  const out: Record<string, boolean> = {};
  const me = ctx.login.toLowerCase();
  const human = (login: unknown, typename?: string) => typeof login === 'string' && login.toLowerCase() !== me && !isBotLogin(login, typename);
  let active = 0;
  const f: Fetcher = {
    id: 'repoPeople',
    priority: 11,
    minCalls: 0,
    maxCalls: 30,
    calls: 0,
    done: !queue.length,
    failed: false,
    ok: false,
    async step() {
      const batch = queue.splice(0, PEOPLE_BATCH);
      if (!batch.length || f.calls >= f.maxCalls) {
        f.done = true;
        return;
      }
      f.calls++;
      const vars: Record<string, unknown> = { since: state.since, until: qRange(ctx.range).split('..')[1] };
      batch.forEach((j, i) => {
        const [owner, name] = j.name.split('/');
        Object.assign(vars, { [`o${i}`]: owner, [`n${i}`]: name, [`a${i}`]: j.after, [`q${i}`]: `repo:${j.name} is:pr -author:${ctx.login} ${BOT_APPS} created:${qRange(ctx.range)}` });
      });
      active++;
      try {
        const { data, warnings } = await ctx.runner.graphql<any>('RepoPeople', repoPeopleQuery(batch.length), vars);
        addWarnings(ctx, warnings);
        batch.forEach((j, i) => {
          const prs = data?.[`p${i}`];
          const h = data?.[`r${i}`]?.defaultBranchRef?.target?.history;
          const key = j.name.toLowerCase();
          if ((prs?.nodes ?? []).some((n: any) => human(n?.author?.login, n?.author?.__typename))) out[key] = true;
          else if ((h?.nodes ?? []).some((n: any) => human(n?.author?.user?.login))) out[key] = true;
          else if (!h || !prs || (prs.issueCount ?? 0) > (prs.nodes ?? []).length) return; // cannot tell
          else if (h.pageInfo?.hasNextPage && h.pageInfo.endCursor && !(j.repo && j.repo.all === j.repo.mine)) queue.push({ ...j, after: h.pageInfo.endCursor });
          else out[key] = false;
        });
        f.ok = true;
        ctx.ds.repoPeople = { ...out };
      } finally {
        active--;
        if (!queue.length && !active) f.done = true;
      }
    },
    estimateRemaining: () => (f.done ? 0 : Math.min(Math.ceil(queue.length / PEOPLE_BATCH), f.maxCalls - f.calls)),
    progress: () => (f.ok ? `people ${Object.keys(out).length}/${want.length} ✓` : 'people –'),
  };
  return f;
}
