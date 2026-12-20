/**
 * The one shame primitive. Owns severity, receipts, expansion and the deep-link anchor.
 *
 * Deep links: the <article> has id `shame-{source}-{id}`. On mount and on every `hashchange`,
 * if location.hash targets this card it expands its receipts, scrolls itself to the centre,
 * takes focus and, once the scroll has settled with the card in view, flashes a ring for 1.2s. (To re-trigger for an unchanged hash, dispatch
 * `window.dispatchEvent(new HashChangeEvent('hashchange'))`.)
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ShameItem } from '../../api/types';
import { formatNumber, pluralize } from '../../lib/format';
import { shameAnchorId } from '../../lib/shame';
import { SEVERITY_STYLES, SOURCE_STYLES } from '../../lib/styles';
import { CountUpText } from '../motion/CountUp';
import { ShameStamp } from '../motion/ShameStamp';
import { SourceBadge } from '../sources/SourceBadge';
import { RichText } from '../text/RichText';
import { ReceiptList } from './ReceiptList';
import { SeverityPill } from './SeverityPill';

export interface ShameCardProps {
  item: ShameItem;
  referenceDate: string;
  quotesWithheld: boolean;
  /** feature: full width, children between summary and receipts */
  variant?: 'card' | 'feature';
  /** SourceBadge sm in the header (finale / mixed contexts) */
  showSource?: boolean;
  /** '#2' top-right */
  rank?: number;
  /** default 5 */
  maxReceipts?: number;
  children?: ReactNode;
}

const FLASH_MS = 1200;
const SCROLL_DELAY_MS = 60;
const SETTLE_TIMEOUT_MS = 3000;

function hashTargets(anchorId: string): boolean {
  return typeof window !== 'undefined' && window.location.hash === `#${anchorId}`;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function metricText(metric: NonNullable<ShameItem['metric']>): string {
  const unit = metric.unit === '%' ? '%' : metric.unit ? ` ${metric.unit}` : '';
  return `${metric.label}: ${formatNumber(metric.value)}${unit}`;
}

export function ShameCard({
  item,
  referenceDate,
  quotesWithheld,
  variant = 'card',
  showSource = false,
  rank,
  maxReceipts = 5,
  children,
}: ShameCardProps) {
  const anchorId = shameAnchorId(item);
  const uid = useId();
  const listId = `${uid}-receipts`;
  const titleId = `${uid}-title`;
  const ref = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(() => hashTargets(anchorId));
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let flashTimer: number | undefined;
    let scrollTimer: number | undefined;
    let settleRaf: number | undefined;
    const startFlash = () => {
      setFlash(true);
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => setFlash(false), FLASH_MS);
    };
    // Flash only once the (smooth) scroll has brought the card into view and settled, so a long
    // scroll doesn't swallow the flash. Gives up waiting after SETTLE_TIMEOUT_MS.
    const flashWhenSettled = () => {
      const started = performance.now();
      let lastTop = Number.NaN;
      let stableFrames = 0;
      const tick = () => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const inView = r.bottom > 0 && r.top < window.innerHeight;
        stableFrames = Math.abs(r.top - lastTop) < 1 ? stableFrames + 1 : 0;
        lastTop = r.top;
        if ((inView && stableFrames >= 3) || performance.now() - started > SETTLE_TIMEOUT_MS) {
          startFlash();
          return;
        }
        settleRaf = window.requestAnimationFrame(tick);
      };
      window.cancelAnimationFrame(settleRaf ?? 0);
      settleRaf = window.requestAnimationFrame(tick);
    };
    const check = () => {
      if (!hashTargets(anchorId)) return;
      setExpanded(true);
      // Deferred: lets the expansion (and a ShameGrid reveal) render, and lets a native
      // fragment scroll start first so ours supersedes it instead of the two cancelling out.
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        const el = ref.current;
        if (!el) return;
        el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
        el.focus({ preventScroll: true });
        flashWhenSettled();
      }, SCROLL_DELAY_MS);
    };
    const raf = window.requestAnimationFrame(check);
    window.addEventListener('hashchange', check);
    return () => {
      window.cancelAnimationFrame(raf);
      window.cancelAnimationFrame(settleRaf ?? 0);
      window.removeEventListener('hashchange', check);
      window.clearTimeout(flashTimer);
      window.clearTimeout(scrollTimer);
    };
  }, [anchorId]);

  const sev = SEVERITY_STYLES[item.severity] ?? SEVERITY_STYLES[1];
  const receipts = item.receipts.slice(0, Math.max(0, maxReceipts));
  const more = receipts.length - 1;
  const ring = SOURCE_STYLES[item.source]?.ring ?? 'focus-visible:ring-slate-300';
  const padding = variant === 'feature' ? 'p-5 md:p-8' : 'p-5 md:p-6';

  return (
    <article
      id={anchorId}
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      className={`relative scroll-mt-20 rounded-xl border border-slate-700/50 border-l-4 ${sev.border} bg-slate-900/60 ${padding} ${sev.extra} transition-shadow duration-300 focus:outline-none ${
        flash ? 'ring-2 ring-shame-3 ring-offset-2 ring-offset-slate-950' : ''
      }`}
    >
      {item.severity === 3 && (
        <ShameStamp
          text="NUCLEAR"
          className={`absolute top-4 ${rank !== undefined ? 'right-14 md:right-16' : 'right-4 md:right-6'}`}
        />
      )}

      <header className="flex flex-wrap items-center gap-2 pr-10">
        <SeverityPill severity={item.severity} />
        {showSource && <SourceBadge source={item.source} size="sm" />}
        {rank !== undefined && (
          <span className="absolute right-5 top-5 font-black tabular-nums text-slate-400 md:right-6 md:top-6">#{rank}</span>
        )}
      </header>

      <h3 id={titleId} className={`mt-3 text-lg font-semibold text-slate-100 ${item.severity === 3 ? 'sm:pr-28' : ''}`}>
        {item.title}
      </h3>
      {item.stat && <CountUpText text={item.stat} className={`mt-1 block text-3xl font-black tabular-nums md:text-4xl ${sev.text}`} />}
      {item.summary && <RichText as="p" text={item.summary} className="mt-2 text-sm text-slate-300 md:text-base" />}
      {item.metric && (
        <p className="mt-3">
          <span className="inline-block rounded-full border border-slate-700 bg-slate-800/60 px-3 py-1 text-xs text-slate-300">
            {metricText(item.metric)}
          </span>
        </p>
      )}

      {children && <div className="mt-6">{children}</div>}

      {receipts.length > 0 && (
        <div className="mt-5">
          <ReceiptList
            receipts={receipts}
            id={listId}
            referenceDate={referenceDate}
            quotesWithheld={quotesWithheld}
            parentSource={item.source}
            visible={expanded ? receipts.length : 1}
          />
          {more > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => setExpanded((v) => !v)}
              className={`mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 ${ring} focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950`}
            >
              <span aria-hidden="true" className={`inline-block transition-transform ${expanded ? 'rotate-90' : ''}`}>
                ▸
              </span>
              {expanded ? 'Hide receipts' : `Show ${more} more ${pluralize(more, 'receipt')}`}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
