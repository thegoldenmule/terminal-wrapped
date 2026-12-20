/**
 * Shared body of every offense: summary, metric, receipts (first one, the rest behind a toggle),
 * footnote and "Brag about this".
 */

import { useId } from 'react';
import type { ShameItem } from '../../api/types';
import { formatNumber, pluralize } from '../../lib/format';
import { Footnote } from '../evidence/Footnote';
import { ReceiptList } from '../evidence/ReceiptList';
import { RichText } from '../text/RichText';

export interface OffenseBodyProps {
  item: ShameItem;
  expanded: boolean;
  onToggle(): void;
  onShare(): void;
  /** hide the summary (when the caller shows it elsewhere) */
  showSummary?: boolean;
}

function metricText(metric: NonNullable<ShameItem['metric']>): string {
  const unit = metric.unit === '%' ? '%' : metric.unit ? ` ${metric.unit}` : '';
  return `${metric.label}: ${formatNumber(metric.value)}${unit}`;
}

const LINK = 'focus-ring inline-flex items-center gap-1.5 rounded-md text-sm font-bold';

export function OffenseBody({ item, expanded, onToggle, onShare, showSummary = true }: OffenseBodyProps) {
  const listId = `${useId()}-receipts`;
  const receipts = item.receipts.slice(0, 5);
  const more = receipts.length - 1;
  const sampled = item.basis === 'sample' && !!item.footnote;
  return (
    <div className="min-w-0">
      {showSummary && item.summary && <RichText as="p" text={item.summary} className="text-base leading-relaxed text-fg" />}
      {item.metric && item.metric.value > 0 && (
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted">{metricText(item.metric)}</p>
      )}
      {receipts.length > 0 && (
        <div className="mt-5">
          <ReceiptList receipts={receipts} id={listId} visible={expanded ? receipts.length : 1} />
        </div>
      )}
      <Footnote text={item.footnote} marker={sampled} className="mt-4" />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        {more > 0 ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={onToggle}
            className={`${LINK} px-1 py-0.5 text-muted hover:text-fg`}
          >
            <span aria-hidden="true" className={`inline-block transition-transform ${expanded ? 'rotate-90' : ''}`}>
              ▸
            </span>
            {expanded ? 'That will do' : `${more} more ${pluralize(more, 'receipt')}. Brace.`}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onShare}
          aria-label={`Share: ${item.title}`}
          className={`${LINK} rounded-full bg-fg px-4 py-2 text-bg hover:opacity-90`}
        >
          Brag about this
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
