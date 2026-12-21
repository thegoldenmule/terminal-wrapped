/**
 * The offenses. The Byline (ai-coauthor) gets its own slide, a plaque. Three solo jokes get a slide
 * each: an offense's stat on top (count-up) with its share line under it as the punchline, no
 * receipt; or the blink-merge beat under an award title, its body as the punchline. Each themed slide leads with
 * its best-ranked offense's share line, its stat as the punchline (count-up), one receipt "For
 * example", up to two "Also:" lines and "Brag about this". No offense at all → "Nothing to report."
 * Every offense links to #charge-{id} in See everything.
 */

import type { ShameItem, StoryBeat } from '../../../api/types';
import { chargeAnchorId, splitStat } from '../../../lib/charges';
import { COPY } from '../../../lib/copy';
import { aiName, type AlsoLine, type OffenseThemeDef } from '../../../lib/themes';
import { Footnote } from '../../evidence/Footnote';
import { ReceiptItem } from '../../evidence/ReceiptItem';
import { CountUpText } from '../../motion/CountUp';
import { StatFigure } from '../../offenses/StatFigure';
import { RichText } from '../../text/RichText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { DISPLAY, LEAD, PRIMARY, SECONDARY, TITLE } from '../styles';

const COMPACT = 'px-4 py-2 text-sm sm:px-6 sm:py-3 sm:text-base';

/** The theme's punchline: the stat's number big, its words beside it. */
function HeroStat({ stat, sampled }: { stat: string; sampled: boolean }) {
  const { lead, rest } = splitStat(stat);
  if (!lead) return <StatFigure stat={stat} sampled={sampled} size="xl" />;
  return (
    <p className="flex min-w-0 flex-wrap items-baseline gap-x-3">
      <span className="font-black leading-[0.9] tracking-tighter tabular-nums text-[clamp(3.5rem,min(16vw,12vh),6.5rem)]">
        <CountUpText text={lead} />
        {sampled && (
          <span aria-hidden="true" className="align-top text-[0.5em] text-muted">
            *
          </span>
        )}
      </span>
      {rest && <span className="min-w-0 break-words text-xl font-extrabold sm:text-3xl">{rest}</span>}
    </p>
  );
}

function BragButton({ item, onShare, compact = false }: { item: ShameItem; onShare(): void; compact?: boolean }) {
  return (
    <button type="button" onClick={onShare} aria-label={`Share: ${item.title}`} className={`${PRIMARY} ${compact ? COMPACT : ''}`}>
      {COPY.brag} <span aria-hidden="true">→</span>
    </button>
  );
}

/**
 * The Byline as an "Employee of the month" plaque: the AI's name, the share of commits that credit
 * it and the kicker. "Credited", never "wrote".
 */
export function BylineSlide({ item, onShare, headingId }: { item: ShameItem; onShare(): void; headingId: string }) {
  const sampled = item.basis === 'sample' && !!item.footnote;
  const name = aiName(item);
  const value = item.metric?.value;
  return (
    <div className="min-w-0">
      <Reveal pop>
        <div className="mx-auto max-w-2xl rounded-[2rem] border-4 border-fg p-2 sm:p-3">
          <div className="rounded-[1.4rem] border-2 border-line bg-panel px-5 py-7 text-center sm:px-10 sm:py-10">
            <p aria-hidden="true" className="text-xs font-black uppercase tracking-[0.14em] text-muted sm:text-sm sm:tracking-[0.3em]">
              ★ {COPY.plaqueEyebrow} ★
            </p>
            <SlideHeading id={headingId} className="mt-4 font-black leading-[0.9] tracking-tighter text-[clamp(3.5rem,min(17vw,15vh),8.5rem)]">
              <span className="sr-only">{COPY.plaqueEyebrow}: </span>
              {name}
            </SlideHeading>
            {value != null && (
              <p className="mx-auto mt-5 max-w-lg text-xl font-bold leading-snug sm:text-3xl">
                Credited on{' '}
                <span className="font-black tabular-nums">
                  <CountUpText text={`${value}%`} />
                  {sampled && <span aria-hidden="true">*</span>}
                </span>{' '}
                of your commits.
              </p>
            )}
            <p className="mx-auto mt-2 max-w-lg text-base font-semibold leading-snug sm:text-xl">{COPY.plaqueKicker}</p>
          </div>
        </div>
      </Reveal>
      {sampled && (
        <Reveal>
          <Footnote text={item.footnote} marker className="mx-auto mt-3 max-w-2xl" />
        </Reveal>
      )}
      <Reveal className="mt-6 flex flex-wrap justify-center gap-3">
        <BragButton item={item} onShare={onShare} />
      </Reveal>
    </div>
  );
}

/** The receipt box, "For example". */
function Example({ receipt }: { receipt: ShameItem['receipts'][number] }) {
  return (
    <Reveal className="rounded-2xl bg-panel p-3 sm:p-5">
      <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-muted">{COPY.forExample}</p>
      <ReceiptItem receipt={receipt} size="lg" />
    </Reveal>
  );
}

/** Brag + the paper trail, for an offense that leads a slide. */
function OffenseButtons({ item, onShare }: { item: ShameItem; onShare(): void }) {
  return (
    <Reveal className="mt-5 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
      <BragButton item={item} onShare={onShare} compact />
      <a href={`#${chargeAnchorId(item.id)}`} className={`${SECONDARY} ${COMPACT}`}>
        The paper trail
      </a>
    </Reveal>
  );
}

/**
 * One offense, one joke: the stat on top (the heading, the number counting up), the share line
 * under it as the punchline, then the buttons. No receipt.
 */
export function SoloSlide({ item, onShare, headingId }: { item: ShameItem; onShare(): void; headingId: string }) {
  const sampled = item.basis === 'sample' && !!item.footnote;
  const { lead, rest } = splitStat(item.stat);
  return (
    <div className="min-w-0">
      <Reveal pop>
        <SlideHeading id={headingId} className="flex min-w-0 flex-wrap items-baseline gap-x-4">
          {lead ? (
            <>
              <span className="font-black leading-[0.85] tracking-tighter tabular-nums text-[clamp(4rem,min(22vw,20vh),10rem)]">
                <CountUpText text={lead} />
                {sampled && (
                  <span aria-hidden="true" className="align-top text-[0.4em] text-muted">
                    *
                  </span>
                )}
              </span>
              {rest && <span className="min-w-0 break-words text-2xl font-extrabold leading-tight sm:text-4xl">{rest}</span>}
            </>
          ) : (
            <span className={DISPLAY}>
              {item.stat}
              {sampled && <span aria-hidden="true">*</span>}
            </span>
          )}
        </SlideHeading>
      </Reveal>
      <Reveal>
        <p className={`mt-6 max-w-4xl sm:mt-8 ${TITLE}`}>{item.shareLine}</p>
      </Reveal>
      {sampled && (
        <Reveal>
          <Footnote text={COPY.sampleNote} marker className="mt-4" />
        </Reveal>
      )}
      <OffenseButtons item={item} onShare={onShare} />
    </div>
  );
}

/**
 * One story beat, one joke. Only blink-merge is a beat solo: an award title ("Your most thorough
 * review", the heading) on top, the beat's headline under it, its body as the punchline.
 */
export function SoloBeatSlide({ beat, headingId }: { beat: StoryBeat; headingId: string }) {
  const sampled = beat.basis === 'sample' && !!beat.footnote;
  return (
    <div className="min-w-0">
      <Reveal pop>
        <p aria-hidden="true" className="text-lg font-black tracking-[0.4em] sm:text-2xl">
          ★★★
        </p>
        <SlideHeading id={headingId} className="mt-2 max-w-5xl font-black leading-[0.88] tracking-tighter text-[clamp(3.2rem,min(13vw,13vh),8rem)]">
          {COPY.blinkTitle}
        </SlideHeading>
      </Reveal>
      <Reveal>
        <p className={`mt-6 max-w-4xl sm:mt-8 ${TITLE}`}>
          <RichText text={beat.headline} />
          {sampled && (
            <span aria-hidden="true" className="align-top text-[0.5em] text-muted">
              *
            </span>
          )}
        </p>
      </Reveal>
      {beat.body && (
        <Reveal>
          <RichText as="p" text={beat.body} className={`mt-3 max-w-3xl sm:mt-4 ${LEAD}`} />
        </Reveal>
      )}
      {beat.footnote && (
        <Reveal>
          <Footnote text={beat.footnote} marker={sampled} className="mt-5" />
        </Reveal>
      )}
    </div>
  );
}

function Also({ line }: { line: AlsoLine }) {
  if (line.kind === 'beat') {
    const { beat } = line;
    return (
      <li className="min-w-0 text-base font-semibold leading-snug sm:text-lg">
        <span className="font-black">{beat.headline}</span>
        {beat.body && (
          <>
            {' '}
            <RichText text={beat.body} boldClassName="font-semibold" />
          </>
        )}
      </li>
    );
  }
  const { item } = line;
  return (
    <li className="min-w-0 text-base font-semibold leading-snug sm:text-lg">
      <a href={`#${chargeAnchorId(item.id)}`} className="focus-ring rounded-sm underline-offset-4 hover:underline">
        <span className="font-black">{item.title}:</span> {item.stat}
        {item.basis === 'sample' && item.footnote ? '*' : ''}
      </a>
    </li>
  );
}

export function ThemeSlide({
  def,
  hero,
  also,
  onShare,
  headingId,
}: {
  def: OffenseThemeDef;
  hero: ShameItem;
  also: AlsoLine[];
  onShare(): void;
  headingId: string;
}) {
  const example = hero.receipts[0];
  const sampled = hero.basis === 'sample' && !!hero.footnote;
  const anySample = sampled || also.some((l) => l.kind === 'offense' && l.item.basis === 'sample' && !!l.item.footnote);
  return (
    <div className="grid min-w-0 gap-y-6 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-center md:gap-x-12">
      <div className="min-w-0">
        <Reveal>
          <Eyebrow>{def.name}</Eyebrow>
        </Reveal>
        <Reveal>
          <SlideHeading id={headingId} className={`mt-5 ${TITLE}`}>
            {hero.shareLine}
          </SlideHeading>
        </Reveal>
        <Reveal className="mt-4 sm:mt-5">
          <HeroStat stat={hero.stat} sampled={sampled} />
        </Reveal>
      </div>
      <div className="min-w-0">
        {example && <Example receipt={example} />}
        {also.length > 0 && (
          <Reveal className="mt-5">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-muted">{COPY.also}</p>
            <ul className="mt-1.5 space-y-1.5">
              {also.map((line) => (
                <Also key={line.kind === 'beat' ? `b-${line.beat.id}` : `o-${line.item.id}`} line={line} />
              ))}
            </ul>
          </Reveal>
        )}
        {anySample && (
          <Reveal>
            <Footnote text={COPY.sampleNote} marker className="mt-4" />
          </Reveal>
        )}
        <OffenseButtons item={hero} onShare={onShare} />
      </div>
    </div>
  );
}

export function CleanSlide({ headingId }: { headingId: string }) {
  return (
    <div>
      <SlideHeading id={headingId}>
        <Reveal as="span" className="block font-black leading-[0.9] tracking-tighter text-[clamp(3.5rem,min(14vw,15vh),9rem)]">
          {COPY.cleanTitle}
        </Reveal>
        <Reveal as="span" className={`mt-6 block ${TITLE}`}>
          {COPY.cleanKicker}
        </Reveal>
      </SlideHeading>
    </div>
  );
}
