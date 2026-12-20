/**
 * One receipt. Every user-written string is a text node (QuoteText / BleepedText).
 *
 * acme/api#412 ↗ · PRIVATE · Nov 3, 2026
 * “LGTM”
 * Rewrite billing reconciliation
 * 1,240 lines in 47s
 */

import type { Receipt } from '../../api/types';
import { formatLongDate } from '../../lib/period';
import { BleepedText } from '../text/BleepedText';
import { QuoteText } from '../text/QuoteText';
import { MaybeLink } from './MaybeLink';

export function ReceiptItem({ receipt, size = 'sm' }: { receipt: Receipt; size?: 'sm' | 'lg' }) {
  const big = size === 'lg';
  return (
    <div className="min-w-0 border-l-2 border-line pl-3">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
        {receipt.label && (
          <MaybeLink href={receipt.url} className="break-all font-mono font-semibold">
            {receipt.label}
          </MaybeLink>
        )}
        {receipt.private && (
          <span className="rounded-sm border border-line px-1 text-[10px] font-bold uppercase tracking-[0.2em]">Private</span>
        )}
        {receipt.at && (
          <>
            <span aria-hidden="true">·</span>
            <time dateTime={receipt.at}>{formatLongDate(receipt.at)}</time>
          </>
        )}
      </p>
      {receipt.quote && (
        <QuoteText text={receipt.quote} className={`mt-1 block break-words font-semibold text-fg ${big ? 'text-lg' : 'text-sm'}`} />
      )}
      {receipt.title && (
        <p className={`mt-1 break-words text-fg ${big ? 'text-lg font-semibold' : 'text-sm'}`}>
          <BleepedText text={receipt.title} />
        </p>
      )}
      {receipt.metric && <p className={`mt-0.5 tabular-nums text-muted ${big ? 'text-base' : 'text-sm'}`}>{receipt.metric}</p>}
    </div>
  );
}
