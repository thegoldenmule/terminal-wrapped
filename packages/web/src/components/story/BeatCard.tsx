/**
 * One full story beat: headline, body, up to 3 receipts, footnote (always visible).
 * A beat that marks days on the calendar carries the same numbered badge.
 */

import type { StoryBeat } from '../../api/types';
import { Footnote } from '../evidence/Footnote';
import { ReceiptList } from '../evidence/ReceiptList';
import { RichText } from '../text/RichText';
import { MarkBadge } from './MarkBadge';

export function BeatCard({ beat, mark }: { beat: StoryBeat; mark?: number }) {
  const sampled = beat.basis === 'sample' && !!beat.footnote;
  return (
    <article className="flex min-w-0 flex-col rounded-2xl bg-panel p-5 md:p-6">
      <h4 className="flex items-start gap-3 text-2xl font-black leading-tight tracking-tight text-fg md:text-[1.75rem]">
        {mark !== undefined && <MarkBadge n={mark} className="mt-1.5 shrink-0" />}
        <span className="min-w-0 break-words">
          {beat.headline}
          {sampled && (
            <span aria-hidden="true" className="text-muted">
              *
            </span>
          )}
        </span>
      </h4>
      {beat.body && <RichText as="p" text={beat.body} className="mt-3 text-base leading-relaxed text-muted" />}
      {beat.receipts.length > 0 && (
        <div className="mt-4">
          <ReceiptList receipts={beat.receipts.slice(0, 3)} />
        </div>
      )}
      <Footnote text={beat.footnote} marker={sampled} className="mt-auto pt-4" />
    </article>
  );
}
