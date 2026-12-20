/**
 * Commits via REST search/commits (commit search exists only in REST).
 * Quarterly windows so the sample covers the whole range, page 1 each (pass 1), page 2 if budget allows.
 * Note: commit search only indexes default branches.
 */
import { normCommitRest } from '../normalize';
import { inRange, splitWindows, ymd } from '../range';
import type { GhCommit } from '../types';
import { fmtN, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface WindowState {
  from: Date;
  to: Date;
  pages: number;
  total?: number;
  done: boolean;
}

export function commitQuery(login: string, w: { from: Date; to: Date }): string {
  return `author:${login} author-date:${ymd(w.from)}..${ymd(w.to)} merge:false`;
}

export function createCommitsFetcher(ctx: FetchCtx, opts: { priority?: number } = {}): Fetcher {
  const windows: WindowState[] = splitWindows(ctx.range, 4).map((w) => ({ ...w, pages: 0, done: false }));
  const bySha = new Map<string, GhCommit>();
  const PER_PAGE = 100;
  const MAX_PAGES = 2;

  const total = () => windows.reduce((s, w) => s + (w.total ?? 0), 0);
  const next = (): WindowState | undefined =>
    windows.find((w) => w.pages === 0) ?? windows.find((w) => !w.done && w.pages < MAX_PAGES);

  const f: Fetcher = {
    id: 'commits',
    priority: opts.priority ?? 6,
    minCalls: windows.length,
    maxCalls: windows.length * MAX_PAGES,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      const w = next();
      if (!w) {
        f.done = true;
        return;
      }
      f.calls++;
      const page = w.pages + 1;
      const body = await ctx.runner.rest<any>('search/commits', {
        q: commitQuery(ctx.login, w),
        sort: 'author-date',
        order: 'desc',
        per_page: PER_PAGE,
        page,
      });
      w.pages = page;
      f.ok = true;
      f.failed = false;
      if (typeof body?.total_count === 'number') w.total = body.total_count;
      const items: any[] = Array.isArray(body?.items) ? body.items : [];
      for (const it of items) {
        const c = normCommitRest(it);
        if (c && inRange(c.authoredAt, ctx.range) && !bySha.has(c.sha)) bySha.set(c.sha, c);
      }
      if (items.length < PER_PAGE || (w.total !== undefined && w.total <= page * PER_PAGE)) w.done = true;
      ctx.ds.commits = [...bySha.values()].sort((a, b) => Date.parse(b.authoredAt) - Date.parse(a.authoredAt));
      ctx.ds.totalsReported = { ...ctx.ds.totalsReported, commits: total() };
      if (!next()) f.done = true;
    },
    estimateRemaining() {
      if (f.done) return 0;
      return windows.reduce((n, w) => n + (w.pages === 0 ? 1 : !w.done && w.pages < MAX_PAGES ? 1 : 0), 0);
    },
    progress() {
      if (!f.ok) return `commits ${f.failed ? '✗' : '–'}`;
      const n = bySha.size;
      const t = total();
      return `commits ${t > n ? `${fmtN(n)}/${fmtN(t)}` : fmtN(n)} ✓`;
    },
  };
  return f;
}
