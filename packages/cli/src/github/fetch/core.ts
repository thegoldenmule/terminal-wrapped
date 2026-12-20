/** Shared fetcher plumbing: the Fetcher contract + a generic cursor-paged fetcher. */
import type { Coverage } from '../../analytics/models';
import type { Logger } from '../../util/logger';
import type { GhRange } from '../range';
import type { GhRunner, GitHubDataset } from '../types';

export interface FetchCtx {
  runner: GhRunner;
  /** analyzed login */
  login: string;
  /** authenticated login (differs under --gh-user) */
  viewer: string;
  range: GhRange;
  deep: boolean;
  logger: Logger;
  ds: GitHubDataset;
  warnings: string[];
}

export interface Fetcher {
  id: string;
  priority: number;
  minCalls: number;
  maxCalls: number;
  /** calls made by this fetcher (attempted) */
  calls: number;
  /** no more useful pages */
  done: boolean;
  /** last step threw a non-budget error */
  failed: boolean;
  /** at least one step succeeded */
  ok: boolean;
  /** performs one API call */
  step(): Promise<void>;
  /** extra calls still worth making (0 when done), breadth included */
  estimateRemaining(): number;
  /** calls that would give unread windows (or the oldest repos) their first page */
  breadthRemaining?(): number;
  /** what this fetcher's list covers (lists with a coverage slot only) */
  coverage?(): Coverage;
  /** makes REST search calls (their own, stricter rate limit) */
  restSearch?: boolean;
  /** short progress token for the summary line, e.g. "reviews 200/312 ✓" */
  progress(): string;
}

export const fmtN = (n: number): string => n.toLocaleString('en-US');

export function addWarnings(ctx: FetchCtx, warnings: string[]): void {
  for (const w of warnings) if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
}

export interface PageResult<T> {
  items: T[];
  total?: number;
  hasNext: boolean;
  endCursor: string | null;
  /** stop paging even if hasNext (e.g. items older than the range) */
  stop?: boolean;
}

export interface PagedConfig<T> {
  id: string;
  label: string;
  priority: number;
  minCalls: number;
  maxCalls: number;
  pageSize: number;
  /** max items to collect */
  cap: number;
  fetchPage(after: string | null): Promise<PageResult<T>>;
  /** write the accumulated items (called after every page) */
  commit(items: T[], total: number | undefined): void;
}

export function makePagedFetcher<T>(cfg: PagedConfig<T>): Fetcher {
  const items: T[] = [];
  let cursor: string | null = null;
  let total: number | undefined;
  const f: Fetcher = {
    id: cfg.id,
    priority: cfg.priority,
    minCalls: cfg.minCalls,
    maxCalls: cfg.maxCalls,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (f.done) return;
      f.calls++;
      const page = await cfg.fetchPage(cursor);
      f.ok = true;
      f.failed = false;
      items.push(...page.items);
      if (page.total !== undefined) total = page.total;
      cursor = page.endCursor;
      if (!page.hasNext || !cursor || page.stop || items.length >= cfg.cap) f.done = true;
      if (items.length > cfg.cap) items.length = cfg.cap;
      cfg.commit(items, total);
    },
    estimateRemaining() {
      if (f.done) return 0;
      const target = Math.min(cfg.cap, total ?? cfg.cap);
      const left = Math.ceil(Math.max(0, target - items.length) / cfg.pageSize);
      return Math.max(0, Math.min(left, cfg.maxCalls - f.calls));
    },
    progress() {
      if (!f.ok) return `${cfg.label} ${f.failed ? '✗' : '–'}`;
      const shown = total !== undefined && total > items.length ? `${fmtN(items.length)}/${fmtN(total)}` : fmtN(items.length);
      return `${cfg.label} ${shown} ✓`;
    },
  };
  return f;
}

/** A fetcher that makes exactly one call. */
export function makeSingleFetcher(cfg: {
  id: string;
  label: string;
  priority: number;
  run(): Promise<void>;
  detail?: () => string;
}): Fetcher {
  const f: Fetcher = {
    id: cfg.id,
    priority: cfg.priority,
    minCalls: 1,
    maxCalls: 1,
    calls: 0,
    done: false,
    failed: false,
    ok: false,
    async step() {
      if (f.done) return;
      f.calls++;
      await cfg.run();
      f.ok = true;
      f.failed = false;
      f.done = true;
    },
    estimateRemaining: () => 0,
    progress: () => (f.ok ? `${cfg.label}${cfg.detail ? ' ' + cfg.detail() : ''} ✓` : `${cfg.label} ${f.failed ? '✗' : '–'}`),
  };
  return f;
}
