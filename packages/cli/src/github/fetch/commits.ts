/**
 * Commits via REST search/commits (commit search exists only in REST), one search per sampling
 * window, 100 per page, at most 2 pages per window. Plus commitWords: exact counts of commits
 * mentioning a word across the whole period (per_page=1, total_count only).
 * Note: commit search only indexes default branches.
 */
import { normCommitRest } from '../normalize';
import { periodMonths, sampleWindows, ymd, type SampleWindow } from '../range';
import type { CommitWord, GhCommit } from '../types';
import { addWarnings, type Fetcher, type FetchCtx } from './core';
import { makeWindowedFetcher, type WindowedFetcher } from './windowed';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function commitQuery(login: string, w: { from: Date; to: Date }): string {
  return `author:${login} author-date:${ymd(w.from)}..${ymd(w.to)} merge:false`;
}

/** total_count, or null when GitHub flags the search as incomplete. */
export function searchTotal(body: any): number | null | undefined {
  if (body?.incomplete_results === true) return null;
  return typeof body?.total_count === 'number' ? body.total_count : undefined;
}

export interface CommitsFetcherOptions {
  priority?: number;
  windows?: SampleWindow[];
  /** default 2 (GraphQL mode); REST fallback uses 1 */
  maxPagesPerWindow?: number;
  /** default 22 */
  maxCalls?: number;
}

export function createCommitsFetcher(ctx: FetchCtx, opts: CommitsFetcherOptions = {}): WindowedFetcher {
  const PER_PAGE = 100;
  return makeWindowedFetcher<GhCommit>({
    id: 'commits',
    label: 'commits',
    priority: opts.priority ?? 5,
    windows: opts.windows ?? sampleWindows(ctx.range),
    monthsTotal: periodMonths(ctx.range).length,
    minWindows: 4,
    maxCalls: opts.maxCalls ?? 22,
    maxPagesPerWindow: opts.maxPagesPerWindow ?? 2,
    pageSize: PER_PAGE,
    restSearch: true,
    async fetchPage(w, cursor) {
      const page = cursor ? Number(cursor) : 1;
      const body = await ctx.runner.rest<any>('search/commits', {
        q: commitQuery(ctx.login, w),
        sort: 'author-date',
        order: 'desc',
        per_page: PER_PAGE,
        page,
      });
      const raw: any[] = Array.isArray(body?.items) ? body.items : [];
      const total = searchTotal(body);
      const items = raw.map(normCommitRest).filter((c): c is GhCommit => !!c);
      const hasNext = raw.length >= PER_PAGE && (typeof total !== 'number' || total > page * PER_PAGE);
      return { items, total, hasNext, endCursor: hasNext ? String(page + 1) : null };
    },
    key: (c) => c.sha,
    sortKey: (c) => {
      const t = Date.parse(c.authoredAt);
      return Number.isFinite(t) ? new Date(t).toISOString() : '';
    },
    commit(items, total) {
      ctx.ds.commits = items;
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, commits: total ?? undefined };
    },
    warn: (m) => addWarnings(ctx, [m]),
  });
}

/** Visit order: the words the story and charges lean on first. */
export const COMMIT_WORDS: CommitWord[] = ['claude', 'fix', 'copilot', 'revert', 'wip'];

export function commitWordQuery(word: CommitWord, login: string, range: { from: Date; to: Date }): string {
  return `${word} ${commitQuery(login, range)}`;
}

/** One REST search per word; minimum 1 call, the rest is breadth. An unreliable total is left out. */
export function createCommitWordsFetcher(ctx: FetchCtx): Fetcher {
  let i = 0;
  const counted: CommitWord[] = [];
  const f: Fetcher = {
    id: 'commitWords',
    priority: 7,
    minCalls: 1,
    maxCalls: COMMIT_WORDS.length,
    restSearch: true,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (i >= COMMIT_WORDS.length) {
        f.done = true;
        return;
      }
      const word = COMMIT_WORDS[i];
      f.calls++;
      const body = await ctx.runner.rest<any>('search/commits', { q: commitWordQuery(word, ctx.login, ctx.range), per_page: 1 });
      i++;
      f.ok = true;
      f.failed = false;
      const total = searchTotal(body);
      const words = { ...(ctx.ds.commitWords ?? {}) };
      if (typeof total === 'number') {
        words[word] = total;
        counted.push(word);
      }
      ctx.ds.commitWords = words;
      if (i >= COMMIT_WORDS.length) f.done = true;
    },
    breadthRemaining: () => (f.done ? 0 : COMMIT_WORDS.length - i),
    estimateRemaining: () => (f.done ? 0 : COMMIT_WORDS.length - i),
    progress: () => (f.ok ? `words ${counted.length}/${COMMIT_WORDS.length} ✓` : `words ${f.failed ? '✗' : '–'}`),
  };
  return f;
}
