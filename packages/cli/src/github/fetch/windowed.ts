/**
 * Windowed list fetcher (authored PRs, commits).
 *
 * The period is split into sampling windows (calendar months, see range.ts). Windows are visited
 * newest first in spread order, so any prefix of reads covers the whole period. Every window gets
 * one page before any window gets a second. A window whose call fails is tried once more, last and
 * with small pages (cursor paging only); if that fails too it is marked failed
 * with one warning; the other windows carry on. Rate-limit, budget and unavailable errors propagate.
 */
import type { Coverage } from '../../analytics/models';
import { spreadOrder, ymd, type SampleWindow } from '../range';
import { GhCallError } from '../runner/errors';
import { fmtN, type Fetcher } from './core';

export interface WindowPage<T> {
  items: T[];
  /** list total for this window; null = GitHub said it is unreliable; undefined = not reported */
  total: number | null | undefined;
  hasNext: boolean;
  endCursor: string | null;
  /** raw node count, when it differs from items.length (filtered nodes) */
  returned?: number;
}

export interface WindowedConfig<T> {
  id: string;
  label: string;
  priority: number;
  windows: SampleWindow[];
  /** story months in the period (coverage denominator) */
  monthsTotal: number;
  /** windows read in pass 1 */
  minWindows: number;
  maxCalls: number;
  maxPagesPerWindow: number;
  /** windows read side by side (default 1) */
  parallel?: number;
  pageSize: number;
  /** cursor paging only: page size for all later calls once the runner had to halve a page */
  smallPageSize?: number;
  fetchPage(w: SampleWindow, cursor: string | null, first: number): Promise<WindowPage<T>>;
  key(item: T): string;
  /** newest first */
  sortKey(item: T): string;
  commit(items: T[], total: number | null): void;
  warn(message: string): void;
}

interface WindowState {
  w: SampleWindow;
  pages: number;
  read: number;
  cursor: string | null;
  total: number | null | undefined;
  /** read to its end (GitHub reported no further page) */
  exhausted: boolean;
  /** no more reading planned */
  done: boolean;
  failed: boolean;
  /** a page is being read */
  busy: boolean;
  /** failed attempts at the current page */
  tries: number;
}

export type WindowedFetcher = Fetcher & {
  coverage(): Coverage;
  breadthRemaining(): number;
  /** current page size (drops after a halved page) */
  readonly pageSize: number;
};

export function makeWindowedFetcher<T>(cfg: WindowedConfig<T>): WindowedFetcher {
  const n = cfg.windows.length;
  // Newest first: spreadOrder over reversed indices.
  const order: WindowState[] = spreadOrder(n).map((i) => ({
    w: cfg.windows[n - 1 - i],
    pages: 0,
    read: 0,
    cursor: null,
    total: undefined,
    exhausted: false,
    done: false,
    failed: false,
    busy: false,
    tries: 0,
  }));
  const byKey = new Map<string, T>();
  let pageSize = cfg.pageSize;

  const open = (ws: WindowState) => !ws.done && !ws.failed && ws.pages < cfg.maxPagesPerWindow;
  const callsLeft = () => Math.max(0, cfg.maxCalls - f.calls);
  /** Fewest pages first, ties in spread order: one page everywhere before a second anywhere. */
  const next = (): WindowState | undefined => {
    let best: WindowState | undefined;
    for (const ws of order) if (open(ws) && !ws.busy && (!best || ws.tries < best.tries || (ws.tries === best.tries && ws.pages < best.pages))) best = ws;
    return best;
  };
  const total = (): number | null => {
    let sum = 0;
    for (const ws of order) {
      if (typeof ws.total !== 'number') return null;
      sum += ws.total;
    }
    return sum;
  };
  const items = () => [...byKey.values()].sort((a, b) => cfg.sortKey(b).localeCompare(cfg.sortKey(a)));
  const settle = () => {
    if (!order.some(open) || callsLeft() <= 0) {
      f.done = true;
      // Nothing read and at least one window failed: the whole list failed.
      if (!f.ok && order.some((ws) => ws.failed)) f.failed = true;
    }
  };

  const f: WindowedFetcher = {
    id: cfg.id,
    priority: cfg.priority,
    minCalls: Math.min(cfg.minWindows, n),
    maxCalls: cfg.maxCalls,
    parallel: cfg.parallel,
    calls: 0,
    done: n === 0,
    failed: false,
    ok: false,
    get pageSize() {
      return pageSize;
    },
    async step() {
      const ws = next();
      if (!ws || callsLeft() <= 0) {
        // Every open window is being read by another step: leave the rest to it.
        if (!order.some((w) => w.busy)) f.done = true;
        return;
      }
      ws.busy = true;
      f.calls++;
      const asked = pageSize;
      let page: WindowPage<T>;
      try {
        page = await cfg.fetchPage(ws.w, ws.cursor, asked);
        ws.busy = false;
      } catch (e) {
        ws.busy = false;
        if (!(e instanceof GhCallError)) throw e;
        // Too heavy for GitHub: once every other window had its turn, try again with small pages.
        if (e.retryable && cfg.smallPageSize && ws.tries === 0) {
          ws.tries++;
          pageSize = Math.min(pageSize, cfg.smallPageSize);
          return;
        }
        ws.failed = true;
        ws.done = true;
        cfg.warn(`${cfg.id}: ${ymd(ws.w.from)}..${ymd(ws.w.to)} not read (${e.message.split('\n')[0].slice(0, 120)})`);
        settle();
        return;
      }
      ws.pages++;
      ws.tries = 0;
      f.ok = true;
      f.failed = false;
      if (page.total !== undefined) ws.total = page.total;
      ws.read += page.items.length;
      for (const it of page.items) {
        const k = cfg.key(it);
        if (k && !byKey.has(k)) byKey.set(k, it);
      }
      const returned = page.returned ?? page.items.length;
      if (cfg.smallPageSize && page.hasNext && returned <= asked / 2) pageSize = Math.min(pageSize, cfg.smallPageSize);
      ws.cursor = page.endCursor;
      if (!page.hasNext || !page.endCursor) {
        ws.exhausted = true;
        ws.done = true;
      }
      cfg.commit(items(), total());
      settle();
    },
    breadthRemaining() {
      if (f.done) return 0;
      return Math.min(order.filter((ws) => ws.pages === 0 && open(ws)).length, callsLeft());
    },
    estimateRemaining() {
      if (f.done) return 0;
      let left = 0;
      for (const ws of order) {
        if (!open(ws)) continue;
        if (ws.pages === 0 || typeof ws.total !== 'number') left += 1;
        else left += Math.max(1, Math.ceil(Math.max(0, ws.total - ws.read) / pageSize));
        left = Math.min(left, Number.MAX_SAFE_INTEGER);
      }
      return Math.min(left, callsLeft());
    },
    coverage() {
      const months = new Set<number>();
      for (const ws of order) if (ws.pages > 0) ws.w.months.forEach((m) => months.add(m));
      const t = total();
      const read = byKey.size;
      return {
        read,
        total: t,
        monthsRead: months.size,
        monthsTotal: cfg.monthsTotal,
        complete: order.length > 0 && order.every((ws) => ws.exhausted && !ws.failed) && t !== null && read >= t,
      };
    },
    progress() {
      if (!f.ok) return `${cfg.label} ${f.failed ? '✗' : '–'}`;
      const c = f.coverage();
      const shown = c.total !== null && c.total > c.read ? `${fmtN(c.read)}/${fmtN(c.total)}` : fmtN(c.read);
      const months = c.monthsRead < c.monthsTotal ? ` (${c.monthsRead}/${c.monthsTotal} mo)` : '';
      const failed = order.filter((ws) => ws.failed).length;
      return `${cfg.label} ${shown}${months}${failed ? ` ${failed}✗` : ''} ✓`;
    },
  };
  return f;
}

/**
 * Months covered by a newest-first list that reached back to `oldest`: every month whose last
 * day is on or after it. Unread (no items) covers nothing.
 */
export function monthsReachedBack(months: { to: Date }[], oldest: string | undefined): number {
  const t = oldest ? Date.parse(oldest) : NaN;
  if (!Number.isFinite(t)) return 0;
  return months.filter((m) => m.to.getTime() >= t).length;
}
