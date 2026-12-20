/**
 * Claude's chapter: an intro ("Claude has notes.") with the one "Show hidden" control, then one
 * slide per sighting: the prompt huge, Claude's caption under it, and "Hide this". Hiding drops the
 * slide from the deck (and the quote from the share picker); focus moves to whatever slide takes
 * its place.
 */

import type { Sighting, Testimony } from '../../../api/types';
import { pluralize } from '../../../lib/format';
import { formatDateSpan, formatDateTime } from '../../../lib/period';
import { BleepedText } from '../../text/BleepedText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { DISPLAY, LEAD, SECONDARY } from '../styles';

export function ClaudeIntroSlide({
  testimony,
  hiddenCount,
  onShowHidden,
  headingId,
}: {
  testimony: Testimony;
  hiddenCount: number;
  onShowHidden(): void;
  headingId: string;
}) {
  const show = () => {
    onShowHidden();
    // The button goes away with the click; keep focus on the slide.
    requestAnimationFrame(() => document.getElementById(headingId)?.focus({ preventScroll: true }));
  };
  return (
    <div>
      <Reveal>
        <Eyebrow>Sightings</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className={`mt-6 ${DISPLAY}`}>
          Claude has notes.
        </SlideHeading>
      </Reveal>
      <Reveal as="p" className={`mt-6 ${LEAD}`}>
        {formatDateSpan(testimony.observed.from, testimony.observed.to)}. Earlier chats weren't kept.
      </Reveal>
      <Reveal as="p" className="mt-3 text-base font-semibold text-muted">
        Your prompts, word for word. Hide any you'd rather not see again.
      </Reveal>
      {hiddenCount > 0 && (
        <Reveal className="mt-8">
          <button type="button" onClick={show} className={SECONDARY}>
            Show hidden ({hiddenCount} {pluralize(hiddenCount, 'note')})
          </button>
        </Reveal>
      )}
    </div>
  );
}

function quoteSize(text: string): string {
  if (text.length > 220) return 'text-2xl sm:text-3xl';
  if (text.length > 110) return 'text-3xl sm:text-5xl';
  if (text.length > 40) return 'text-[clamp(2.2rem,min(7vw,8vh),4.5rem)]';
  return 'text-[clamp(2.8rem,min(10vw,11vh),6.5rem)]';
}

export function SightingSlide({ sighting, onHide, headingId }: { sighting: Sighting; onHide(): void; headingId: string }) {
  return (
    <div className="min-w-0">
      <Reveal>
        <SlideHeading id={headingId}>
          <Eyebrow as="span" className="block w-fit">
            <span className="sr-only">Claude sighting: </span>
            {sighting.title}
          </Eyebrow>
        </SlideHeading>
      </Reveal>
      <Reveal>
        <blockquote
          className={`mt-8 break-words font-black leading-[1.02] tracking-tight ${sighting.quote ? quoteSize(sighting.quote) : 'text-4xl'}`}
        >
          {sighting.quote ? (
            <>
              <span aria-hidden="true">“</span>
              <BleepedText text={sighting.quote} />
              <span aria-hidden="true">”</span>
            </>
          ) : (
            <span className="font-mono text-muted">[withheld]</span>
          )}
        </blockquote>
      </Reveal>
      <Reveal className="mt-8 flex gap-3">
        <span aria-hidden="true" className="mt-1 h-auto w-1.5 shrink-0 rounded-full bg-fg" />
        <p className={LEAD}>
          <span className="font-black">Claude: </span>
          {sighting.caption}
        </p>
      </Reveal>
      <Reveal className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm font-semibold text-muted">
          {sighting.metric && <span className="mr-3 font-black tabular-nums text-fg">{sighting.metric}</span>}
          <time dateTime={sighting.at}>{formatDateTime(sighting.at)}</time>
        </p>
        <button type="button" onClick={onHide} aria-label={`Hide this: ${sighting.title}`} className={`${SECONDARY} px-4 py-2 text-sm`}>
          Hide this
        </button>
      </Reveal>
    </div>
  );
}
