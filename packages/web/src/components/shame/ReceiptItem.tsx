/**
 * One piece of evidence. Quotes are rendered as text nodes only (QuoteText).
 *
 * EXHIBIT A · acme/api#412 ↗ · 3 weeks ago
 * “lgtm”
 * Refactor billing service to event sourcing
 * 1,240 lines in 47s
 */

import type { Receipt } from '../../api/types';
import { formatRelative, toDate } from '../../lib/format';
import { BleepedText } from '../text/BleepedText';
import { QuoteText } from '../text/QuoteText';
import { Redacted } from '../text/Redacted';
import { SourceIcon } from '../sources/SourceIcon';
import { MaybeLink } from './MaybeLink';

export interface ReceiptItemProps {
  receipt: Receipt;
  exhibit?: string;
  referenceDate: string;
  quotesWithheld: boolean;
  /** e.g. 'Fastest merge'; replaces the 'EXHIBIT A' eyebrow */
  caption?: string;
  /** prepend SourceIcon (use when receipt.source differs from the card's source) */
  showSource?: boolean;
}

function absoluteDate(iso: string): string {
  const d = toDate(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function ReceiptItem({ receipt, exhibit, referenceDate, quotesWithheld, caption, showSource }: ReceiptItemProps) {
  const eyebrow = caption ?? (exhibit ? `Exhibit ${exhibit}` : undefined);
  const relative = receipt.at ? formatRelative(receipt.at, referenceDate) : '';
  const showRedacted = !receipt.quote && !receipt.title && quotesWithheld;

  return (
    <div className="min-w-0 border-l-2 border-slate-700 pl-3">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs uppercase tracking-wider text-slate-400">
        {showSource && (
          <span className="inline-flex items-center" title={`From ${receipt.source}`}>
            <SourceIcon source={receipt.source} className="h-3.5 w-3.5" />
            <span className="sr-only">{receipt.source}: </span>
          </span>
        )}
        {eyebrow && <span className="font-semibold">{eyebrow}</span>}
        {eyebrow && receipt.label && <span aria-hidden="true">·</span>}
        {receipt.label && (
          <MaybeLink href={receipt.url} className="font-mono normal-case tracking-normal text-slate-300 break-all">
            {receipt.label}
          </MaybeLink>
        )}
        {receipt.at && relative && (
          <>
            <span aria-hidden="true">·</span>
            <time dateTime={receipt.at} title={absoluteDate(receipt.at)} className="normal-case tracking-normal">
              {relative}
            </time>
          </>
        )}
      </p>
      {receipt.quote && <QuoteText text={receipt.quote} className="mt-1 block text-sm text-slate-100 break-words" />}
      {showRedacted && (
        <div className="mt-1">
          <Redacted bars={2} />
        </div>
      )}
      {receipt.title && (
        <p className="mt-1 truncate text-sm text-slate-400" title={receipt.title}>
          <BleepedText text={receipt.title} />
        </p>
      )}
      {receipt.metric && <p className="mt-1 text-sm font-medium text-slate-200">{receipt.metric}</p>}
    </div>
  );
}
