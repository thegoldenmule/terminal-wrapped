/**
 * The roast: an intro, one slide each for the top three offenses (giant stat, title, summary, best
 * receipt, "Share this"), one compact slide for the rest, or "Squeaky clean" when there are none.
 * "All receipts" and every row of the rest link to #charge-{id} in the "See everything" view.
 */

import type { ShameItem } from '../../../api/types';
import { chargeAnchorId, rankLabel } from '../../../lib/charges';
import { pluralize } from '../../../lib/format';
import { Footnote } from '../../evidence/Footnote';
import { ReceiptItem } from '../../evidence/ReceiptItem';
import { CountUp } from '../../motion/CountUp';
import { StatFigure } from '../../offenses/StatFigure';
import { RichText } from '../../text/RichText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { DISPLAY, HUGE, LEAD, PRIMARY, SECONDARY, TITLE } from '../styles';

export function OffensesIntroSlide({ count, headingId }: { count: number; headingId: string }) {
  return (
    <div>
      <Reveal>
        <Eyebrow>The roast</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className={`mt-6 ${DISPLAY}`}>
          Now for the roast.
        </SlideHeading>
      </Reveal>
      <Reveal pop className={`mt-8 tabular-nums ${HUGE}`}>
        <CountUp value={count} duration={1} />
      </Reveal>
      <Reveal as="p" className={`mt-2 ${TITLE}`}>
        {pluralize(count, 'offense')}.
      </Reveal>
      <Reveal as="p" className={`mt-4 ${LEAD} text-muted`}>
        Worst first. You did this.
      </Reveal>
    </div>
  );
}

export function OffenseSlide({ item, onShare, headingId }: { item: ShameItem; onShare(): void; headingId: string }) {
  const best = item.receipts[0];
  const sampled = item.basis === 'sample' && !!item.footnote;
  return (
    <div className="grid min-w-0 gap-y-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center md:gap-x-14">
      <div className="min-w-0">
        <Reveal>
          <Eyebrow>{item.rank === 1 ? 'Your #1 offense' : `Offense ${rankLabel(item.rank)}`}</Eyebrow>
        </Reveal>
        <Reveal className="mt-6">
          <StatFigure stat={item.stat} sampled={sampled} size="hero" />
        </Reveal>
        <Reveal>
          <SlideHeading id={headingId} className={`mt-6 ${TITLE}`}>
            <span className="sr-only">{rankLabel(item.rank)}: </span>
            {item.title}
          </SlideHeading>
        </Reveal>
      </div>
      <div className="min-w-0">
        {item.summary && (
          <Reveal>
            <RichText as="p" text={item.summary} className="text-lg font-semibold leading-snug sm:text-xl" />
          </Reveal>
        )}
        {best && (
          <Reveal className="mt-6 rounded-2xl bg-panel p-4 sm:p-5">
            <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-muted">Receipt</p>
            <ReceiptItem receipt={best} size="lg" />
          </Reveal>
        )}
        {item.footnote && (
          <Reveal>
            <Footnote text={item.footnote} marker={sampled} className="mt-4" />
          </Reveal>
        )}
        <Reveal className="mt-7 flex flex-wrap gap-3">
          <button type="button" onClick={onShare} aria-label={`Share this: ${item.title}`} className={PRIMARY}>
            Share this <span aria-hidden="true">→</span>
          </button>
          <a href={`#${chargeAnchorId(item.id)}`} className={SECONDARY}>
            {item.receipts.length > 1 ? `All ${item.receipts.length} receipts` : 'See it in full'}
          </a>
        </Reveal>
      </div>
    </div>
  );
}

export function OffenseRestSlide({ items, headingId }: { items: ShameItem[]; headingId: string }) {
  return (
    <div className="min-w-0">
      <Reveal>
        <Eyebrow>And the rest</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className={`mt-6 ${TITLE}`}>
          {items.length} more {pluralize(items.length, 'offense')}. Briefly.
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-6">
        <ol className="grid gap-x-6 gap-y-0.5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="min-w-0">
              <a
                href={`#${chargeAnchorId(item.id)}`}
                className="focus-ring group flex items-baseline gap-3 rounded-xl px-2 py-1.5 hover:bg-panel"
              >
                <span className="w-9 shrink-0 font-mono text-sm font-black text-muted">{rankLabel(item.rank)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-black leading-tight sm:text-lg">{item.title}</span>
                  <span className="block truncate text-sm font-semibold text-muted">
                    {item.stat}
                    {item.basis === 'sample' && item.footnote ? '*' : ''}
                  </span>
                </span>
                <span aria-hidden="true" className="shrink-0 font-black opacity-0 transition-opacity group-hover:opacity-100">
                  →
                </span>
              </a>
            </li>
          ))}
        </ol>
      </Reveal>
      <Reveal as="p" className="mt-4 text-sm font-semibold text-muted">
        Tap one for the receipts.{items.some((i) => i.basis === 'sample' && i.footnote) ? ' * From what GitHub let us read.' : ''}
      </Reveal>
    </div>
  );
}

export function CleanSlide({ headingId }: { headingId: string }) {
  return (
    <div>
      <Reveal>
        <Eyebrow>The roast</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className="mt-6 font-black leading-[0.9] tracking-tighter text-[clamp(3.5rem,15vw,9rem)]">
          Squeaky clean.
        </SlideHeading>
      </Reveal>
      <Reveal as="p" className={`mt-6 ${TITLE}`}>
        Suspicious, but clean.
      </Reveal>
      <Reveal as="p" className={`mt-6 ${LEAD} text-muted`}>
        We checked. Twice.
      </Reveal>
    </div>
  );
}
