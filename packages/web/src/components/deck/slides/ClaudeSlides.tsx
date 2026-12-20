/**
 * Claude kept notes: at most three slides. Each sighting is a sent chat bubble with "Read {time}",
 * then "Claude is typing…", then Claude's caption as the reply. At most one is "said vs did": the
 * prompt next to the GitHub offense it contradicts. The first slide carries the eyebrow and, when
 * anything is hidden, "Show hidden prompts (n)"; the last carries any extra sightings as a strip.
 * "Hide this prompt" (a small utility link, for screen sharing) drops a sighting from the deck and the
 * share picker.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ShameItem, Sighting, SightingType, Testimony } from '../../../api/types';
import { splitStat } from '../../../lib/charges';
import { claudeEyebrow, COPY } from '../../../lib/copy';
import { formatMonthDay } from '../../../lib/period';
import type { ClaudeSlideBase } from '../../../lib/slides';
import { Footnote } from '../../evidence/Footnote';
import { CountUpText } from '../../motion/CountUp';
import { BleepedText } from '../../text/BleepedText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { SECONDARY } from '../styles';

export interface ClaudeSlideProps extends ClaudeSlideBase {
  testimony: Testimony;
  onHide(type: SightingType): void;
  onShowHidden(): void;
  headingId: string;
}

/** "2:14 AM", in the browser's time zone (the machine the transcripts came from). */
function readTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function bubbleSize(text: string): string {
  if (text.length > 220) return 'text-lg sm:text-xl';
  if (text.length > 110) return 'text-xl sm:text-2xl';
  if (text.length > 40) return 'text-2xl sm:text-3xl';
  return 'text-3xl sm:text-4xl';
}

function Quote({ sighting }: { sighting: Sighting }) {
  return sighting.quote ? <BleepedText text={sighting.quote} /> : <span className="font-mono opacity-80">[withheld]</span>;
}

/** The first slide's eyebrow and "bring them back". */
function ClaudeTop({ testimony, first, hiddenCount, onShowHidden }: Pick<ClaudeSlideProps, 'testimony' | 'first' | 'hiddenCount' | 'onShowHidden'>) {
  if (!first) return null;
  return (
    <Reveal className="mb-6 flex flex-wrap items-center gap-3">
      <Eyebrow className="whitespace-normal normal-case tracking-normal">{claudeEyebrow(formatMonthDay(testimony.observed.from.slice(0, 10)))}</Eyebrow>
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={onShowHidden}
          className={`${SECONDARY} px-4 py-1.5 text-sm`}
        >
          {COPY.showHidden(hiddenCount)}
        </button>
      )}
    </Reveal>
  );
}

/** A small utility, not a joke: hides a prompt from the deck and the share picker. */
function HideButton({ sighting, onHide }: { sighting: Sighting; onHide(type: SightingType): void }) {
  return (
    <button
      type="button"
      onClick={() => onHide(sighting.type)}
      aria-label={`${COPY.hide}: ${sighting.title}`}
      className="focus-ring rounded-md px-1 text-xs font-semibold text-muted underline underline-offset-4 hover:text-fg"
    >
      {COPY.hide}
    </button>
  );
}

/** Extra sightings past the third slide: quote and caption, small. */
function Extras({ extras, onHide }: { extras: Sighting[]; onHide(type: SightingType): void }) {
  if (extras.length === 0) return null;
  return (
    <Reveal className="mt-6 border-t border-line pt-4">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-muted">{COPY.moreNotes}</p>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {extras.map((s) => (
          <li key={s.type} className="min-w-0 text-sm">
            <p className="break-words font-black">
              <span aria-hidden="true">“</span>
              <Quote sighting={s} />
              <span aria-hidden="true">”</span>
            </p>
            <p className="mt-0.5 text-muted">
              <span className="font-bold text-fg">Claude: </span>
              {s.caption}
            </p>
            <HideButton sighting={s} onHide={onHide} />
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

/** "Claude is typing…" for a beat, then the reply. Reduced motion: the reply at once. */
function Reply({ caption }: { caption: string }) {
  const reduce = useReducedMotion();
  const [typing, setTyping] = useState(!reduce);
  useEffect(() => {
    if (reduce) return;
    const t = window.setTimeout(() => setTyping(false), 1400);
    return () => window.clearTimeout(t);
  }, [reduce]);
  return (
    <div className="mt-5 flex min-h-[4.5rem] flex-col items-start">
      <p className="mb-1 text-xs font-bold text-muted" aria-hidden={typing ? undefined : true}>
        {typing ? COPY.claudeTyping : 'Claude'}
      </p>
      {typing ? (
        <span aria-hidden="true" className="inline-flex gap-1.5 rounded-3xl rounded-bl-md bg-panel px-5 py-4">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="h-2.5 w-2.5 rounded-full bg-fg"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
            />
          ))}
        </span>
      ) : (
        <motion.p
          initial={reduce ? false : { opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="max-w-[85%] rounded-3xl rounded-bl-md bg-panel px-5 py-3 text-xl font-bold leading-snug sm:text-2xl"
        >
          <span className="sr-only">Claude: </span>
          {caption}
        </motion.p>
      )}
    </div>
  );
}

export function SightingSlide(props: ClaudeSlideProps) {
  const { sighting, extras, onHide, headingId } = props;
  return (
    <div className="min-w-0">
      <ClaudeTop {...props} />
      <Reveal>
        <SlideHeading id={headingId} className="text-sm font-black uppercase tracking-[0.2em] text-muted">
          {sighting.title}
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-4 flex flex-col items-end">
        <p
          className={`max-w-[90%] break-words rounded-3xl rounded-br-md bg-fg px-5 py-3 font-black leading-tight text-bg ${
            sighting.quote ? bubbleSize(sighting.quote) : 'text-2xl'
          }`}
        >
          <span className="sr-only">You: </span>
          <Quote sighting={sighting} />
        </p>
        <p className="mt-1 text-xs font-bold text-muted">
          Read <time dateTime={sighting.at}>{readTime(sighting.at)}</time>
        </p>
      </Reveal>
      <Reveal>
        <Reply caption={sighting.caption} />
      </Reveal>
      <Reveal className="mt-5">
        <HideButton sighting={sighting} onHide={onHide} />
      </Reveal>
      <Extras extras={extras} onHide={onHide} />
    </div>
  );
}

export function SaidDidSlide(props: ClaudeSlideProps & { item: ShameItem }) {
  const { sighting, item, extras, onHide, headingId } = props;
  const { lead, rest } = splitStat(item.stat);
  const sampled = item.basis === 'sample' && !!item.footnote;
  return (
    <div className="min-w-0">
      <ClaudeTop {...props} />
      <Reveal>
        <SlideHeading id={headingId} className="text-sm font-black uppercase tracking-[0.2em] text-muted">
          {sighting.title}
        </SlideHeading>
      </Reveal>
      <div className="mt-5 grid gap-4 md:grid-cols-2 md:gap-6">
        <Reveal className="min-w-0 rounded-3xl bg-panel p-5 sm:p-6">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-muted">{COPY.saidLabel}</p>
          <p className={`mt-3 break-words font-black leading-tight ${sighting.quote ? bubbleSize(sighting.quote) : 'text-2xl'}`}>
            <span aria-hidden="true">“</span>
            <Quote sighting={sighting} />
            <span aria-hidden="true">”</span>
          </p>
        </Reveal>
        <Reveal className="min-w-0 rounded-3xl bg-fg p-5 text-bg sm:p-6">
          <p className="text-xs font-black uppercase tracking-[0.2em]">{COPY.didLabel}</p>
          <p className="mt-3 break-words font-black leading-tight">
            {lead ? (
              <>
                <span className="block text-5xl tabular-nums tracking-tighter sm:text-6xl">
                  <CountUpText text={lead} />
                  {sampled && <span aria-hidden="true">*</span>}
                </span>
                {rest && <span className="mt-1 block text-2xl sm:text-3xl">{rest}</span>}
              </>
            ) : (
              <span className="text-3xl">{item.stat}</span>
            )}
          </p>
        </Reveal>
      </div>
      {sampled && (
        <Reveal>
          <Footnote text={COPY.sampleNote} marker className="mt-2" />
        </Reveal>
      )}
      <Reveal className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-lg font-bold">
          <span className="font-black">Claude: </span>
          {sighting.caption}
        </p>
      </Reveal>
      <Reveal className="mt-4">
        <HideButton sighting={sighting} onHide={onHide} />
      </Reveal>
      <Extras extras={extras} onHide={onHide} />
    </div>
  );
}

export function ClaudeHiddenSlide({ hiddenCount, onShowHidden, headingId }: { hiddenCount: number; onShowHidden(): void; headingId: string }) {
  return (
    <div>
      <Reveal>
        <SlideHeading id={headingId} className="font-black leading-[0.95] tracking-tight text-[clamp(2.2rem,min(8vw,9vh),5rem)]">
          {COPY.allHiddenTitle}
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-8">
        <button
          type="button"
          onClick={onShowHidden}
          className={SECONDARY}
        >
          {COPY.showHidden(hiddenCount)}
        </button>
      </Reveal>
    </div>
  );
}
