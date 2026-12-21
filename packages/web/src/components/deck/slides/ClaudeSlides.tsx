/**
 * The Claude slides: at most three, one per layout, so neighbouring Claude slides never look alike.
 * On each the sighting's title is the headline, the biggest thing on the slide; the prompt and
 * Claude's one-line reply come under it.
 *
 *   poster    the title gigantic and centred, like a motivational poster; under it a carousel of
 *             every prompt of that kind (`Sighting.quotes`), turning on its own
 *   chat      the prompt as a sent bubble with "Read {time}", then "Claude is typing…", then the reply
 *   terminal  a dark terminal panel: "> {prompt}", then the reply as output
 */

import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useState, type CSSProperties, type FocusEvent } from 'react';
import type { Sighting } from '../../../api/types';
import { carouselMs, sightingQuotes, wrapIndex } from '../../../lib/claudeQuotes';
import { COPY } from '../../../lib/copy';
import { themeVars } from '../../../lib/palette';
import type { ClaudeLayout } from '../../../lib/slides';
import { BleepedText } from '../../text/BleepedText';
import { Reveal, SlideHeading } from '../parts';

export interface ClaudeSlideProps {
  sighting: Sighting;
  layout: ClaudeLayout;
  headingId: string;
}

/**
 * A title size that fits its longest word on one line of the slide's column (cqi: the column is the
 * size container), capped by the window height and a maximum.
 */
function titleStyle(title: string, vh: number, maxRem: number): CSSProperties {
  const longest = Math.max(4, ...title.split(/\s+/).map((w) => Array.from(w).length));
  return { fontSize: `min(calc(100cqi / ${(longest * 0.68).toFixed(2)}), ${vh}vh, ${maxRem}rem)` };
}

/** The column every Claude slide sits in: the size container the title is fitted to. */
const COLUMN: CSSProperties = { containerType: 'inline-size' };

/** "2:14 AM", in the browser's time zone (the machine the transcripts came from). */
function readTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function quoteSize(text: string): string {
  if (text.length > 80) return 'text-xl sm:text-2xl';
  if (text.length > 40) return 'text-2xl sm:text-3xl';
  return 'text-3xl sm:text-4xl';
}

function Quote({ sighting }: { sighting: Sighting }) {
  return sighting.quote ? <BleepedText text={sighting.quote} /> : <span className="font-mono opacity-80">[withheld]</span>;
}

function Title({ sighting, headingId, className, style }: { sighting: Sighting; headingId: string; className: string; style: CSSProperties }) {
  return (
    <Reveal>
      <SlideHeading id={headingId} className={className}>
        <span style={style} className="block">
          {sighting.title}
        </span>
      </SlideHeading>
    </Reveal>
  );
}

/** Small round control under the carousel and the replays. Buttons never advance the deck. */
const CONTROL =
  'inline-flex h-9 min-w-9 items-center justify-center rounded-full border-2 border-fg px-3 text-sm font-black text-fg transition-colors hover:bg-fg hover:text-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg';

/**
 * The poster's quotes: every prompt of this kind, one at a time. Turns on its own (2.5s + 60ms a
 * character, 3–9s), pauses on hover and focus, stops for good once you press back or next, and
 * stops when the slide leaves. Reduced motion: no turning, no fade; the buttons still work. All
 * quotes share one grid cell, so the box is as tall as the tallest and the slide never jumps.
 */
function QuoteCarousel({ sighting }: { sighting: Sighting }) {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const quotes = useMemo(() => sightingQuotes(sighting), [sighting]);
  const n = quotes.length;
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [manual, setManual] = useState(false);
  const [said, setSaid] = useState('');

  const auto = n > 1 && !reduce && present && !manual && !hovered && !focused;
  useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(() => setIndex((i) => wrapIndex(i + 1, n)), carouselMs(quotes[index]));
    return () => window.clearTimeout(t);
  }, [auto, index, n, quotes]);

  const step = (by: number) => {
    const i = wrapIndex(index + by, n);
    setManual(true);
    setIndex(i);
    setSaid(`Quote ${i + 1} of ${n}: ${quotes[i]}`);
  };
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
  };

  if (n <= 1) {
    return (
      <p className={`mx-auto max-w-2xl break-words font-semibold italic leading-tight ${n ? quoteSize(quotes[0]) : 'text-2xl'}`}>
        <span className="sr-only">You: </span>
        <span aria-hidden="true">“</span>
        <Quote sighting={sighting} />
        <span aria-hidden="true">”</span>
      </p>
    );
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Your prompts of this kind"
      data-no-advance
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      className="mx-auto max-w-2xl"
    >
      <div className="grid">
        {quotes.map((q, i) => (
          <motion.p
            key={i}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${n}`}
            aria-hidden={i === index ? undefined : true}
            initial={false}
            animate={{ opacity: i === index ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 0.35 }}
            className={`col-start-1 row-start-1 self-center break-words font-semibold italic leading-tight ${quoteSize(q)} ${
              i === index ? '' : 'pointer-events-none select-none'
            }`}
          >
            <span className="sr-only">You: </span>
            <span aria-hidden="true">“</span>
            <BleepedText text={q} />
            <span aria-hidden="true">”</span>
          </motion.p>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-center gap-3 sm:mt-6">
        <button type="button" className={CONTROL} aria-label="Previous quote" onClick={() => step(-1)}>
          <span aria-hidden="true">‹</span>
        </button>
        <span className="min-w-[3.5rem] text-sm font-black tabular-nums" aria-hidden="true">
          {index + 1} / {n}
        </span>
        <button type="button" className={CONTROL} aria-label="Next quote" onClick={() => step(1)}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {said}
      </p>
    </div>
  );
}

/** Layout A: a motivational poster. */
function Poster({ sighting, headingId }: ClaudeSlideProps) {
  return (
    <div className="min-w-0 text-center" style={COLUMN}>
      <Title
        sighting={sighting}
        headingId={headingId}
        className="font-black uppercase leading-[0.86] tracking-tighter"
        style={titleStyle(sighting.title.toUpperCase(), 17, 9)}
      />
      <Reveal>
        <div aria-hidden="true" className="mx-auto mt-6 h-1.5 w-24 rounded-full bg-fg sm:mt-8" />
      </Reveal>
      <Reveal className="mt-6 sm:mt-8">
        <QuoteCarousel sighting={sighting} />
      </Reveal>
    </div>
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

/** Layout B: the chat. */
function Chat({ sighting, headingId }: ClaudeSlideProps) {
  return (
    <div className="min-w-0" style={COLUMN}>
      <Title
        sighting={sighting}
        headingId={headingId}
        className="font-black leading-[0.9] tracking-tight"
        style={titleStyle(sighting.title, 12, 6.5)}
      />
      <Reveal className="mt-6 flex flex-col items-end sm:mt-8">
        <p
          className={`max-w-[90%] break-words rounded-3xl rounded-br-md bg-fg px-5 py-3 font-black leading-tight text-bg ${
            sighting.quote ? quoteSize(sighting.quote) : 'text-2xl'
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
    </div>
  );
}

/** A block cursor after the output; still under reduced motion. */
function Cursor() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      className="ml-1 inline-block h-[1.1em] w-[0.6em] translate-y-[0.2em] bg-fg"
      animate={reduce ? undefined : { opacity: [1, 1, 0, 0] }}
      transition={reduce ? undefined : { duration: 1, repeat: Infinity, times: [0, 0.5, 0.5, 1] }}
    />
  );
}

/** Layout C: the terminal. The panel always wears the ink theme, so its text keeps its contrast. */
function Terminal({ sighting, headingId }: ClaudeSlideProps) {
  return (
    <div className="min-w-0" style={COLUMN}>
      <Title
        sighting={sighting}
        headingId={headingId}
        className="font-black leading-[0.9] tracking-tight"
        style={titleStyle(sighting.title, 12, 6.5)}
      />
      <Reveal className="mt-6 sm:mt-8">
        <div style={themeVars('ink') as CSSProperties} className="overflow-hidden rounded-2xl bg-bg text-fg shadow-2xl">
          <div aria-hidden="true" className="flex items-center gap-2 border-b border-line px-4 py-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 w-3 rounded-full bg-line" />
            ))}
            <span className="ml-2 font-mono text-xs text-muted">claude — zsh</span>
          </div>
          <div className="space-y-4 px-5 py-5 font-mono sm:px-7 sm:py-6">
            <p className={`break-words font-bold leading-snug ${sighting.quote && sighting.quote.length > 60 ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'}`}>
              <span aria-hidden="true" className="mr-3 text-accent">
                &gt;
              </span>
              <span className="sr-only">You: </span>
              <Quote sighting={sighting} />
            </p>
            <p className="break-words text-base leading-snug text-muted sm:text-lg">
              <span aria-hidden="true" className="mr-3">
                ⏺
              </span>
              <span className="sr-only">Claude: </span>
              {sighting.caption}
              <Cursor />
            </p>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

export function ClaudeSlide(props: ClaudeSlideProps) {
  switch (props.layout) {
    case 'poster':
      return <Poster {...props} />;
    case 'chat':
      return <Chat {...props} />;
    case 'terminal':
      return <Terminal {...props} />;
  }
}
