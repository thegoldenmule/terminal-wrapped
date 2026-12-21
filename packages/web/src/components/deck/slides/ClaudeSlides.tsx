/**
 * The Claude slides: at most three, one per layout, so neighbouring Claude slides never look alike.
 * On each the sighting's title is the headline, the biggest thing on the slide; the prompt and
 * Claude's one-line reply come under it.
 *
 *   poster    the title gigantic and centred, like a motivational poster; under it a carousel of
 *             every prompt of that kind (`Sighting.quotes`), turning on its own
 *   chat      every prompt of that kind arriving as sent bubbles, each "Read" (the first with its
 *             time), then "Claude is typing…", then the reply. With a tally (minimum viable
 *             management): each small prompt answered by a big block of Claude's tool calls, then
 *             the tally in big type, and no reply
 *   terminal  a dark terminal panel: a log of tool calls to "Human", each answered with a prompt,
 *             then the reply as output (The Trained Human: a line of its own above the panel, and
 *             the reply after a beat, in big type)
 */

import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent } from 'react';
import type { Sighting, SightingTally } from '../../../api/types';
import {
  carouselMs,
  chatDelays,
  firstStep,
  PUNCHLINE_BEAT_MS,
  sightingQuotes,
  tallyLabel,
  tallyLines,
  terminalDelays,
  workDelays,
  workEntries,
  workWidthPct,
  wrapIndex,
  type WorkEntry,
} from '../../../lib/claudeQuotes';
import { COPY } from '../../../lib/copy';
import { themeVars } from '../../../lib/palette';
import type { ClaudeLayout } from '../../../lib/slides';
import { CountUp } from '../../motion/CountUp';
import { BleepedText } from '../../text/BleepedText';
import { RichText } from '../../text/RichText';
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
      <div className="live-only mt-5 flex items-center justify-center gap-3 sm:mt-6">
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
        TYPING_DOTS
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

/**
 * A timed sequence: returns the current step, 0..delays.length, moving on after delays[step] ms.
 * Leading zero delays are skipped. Stops while the slide is leaving; reduced motion: the last step
 * at once. A new runKey starts it over (Replay).
 */
function useSteps(delays: readonly number[], runKey: number): number {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const start = firstStep(delays);
  const [state, setState] = useState({ runKey, step: start });
  if (state.runKey !== runKey) setState({ runKey, step: start });
  const step = reduce ? delays.length : state.runKey === runKey ? state.step : start;
  useEffect(() => {
    if (reduce || !present || step >= delays.length) return;
    const t = window.setTimeout(() => setState((s) => ({ ...s, step: s.step + 1 })), delays[step]);
    return () => window.clearTimeout(t);
  }, [reduce, present, step, delays]);
  return step;
}

/** The fixed-height box a thread scrolls up in: newest at the bottom, the top edge faded. */
const SCROLL_UP: CSSProperties = {
  maskImage: 'linear-gradient(to bottom, transparent, #000 3rem)',
  WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 3rem)',
};

function Replay({ show, onReplay }: { show: boolean; onReplay(): void }) {
  return (
    <div data-no-advance className={`live-only mt-2 flex justify-end ${show ? '' : 'invisible'}`}>
      <button type="button" className={CONTROL} onClick={onReplay} tabIndex={show ? undefined : -1} aria-hidden={show ? undefined : true}>
        <span aria-hidden="true" className="mr-1.5">
          ↻
        </span>
        Replay
      </button>
    </div>
  );
}

const TYPING_DOTS = (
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
);

function threadSize(text: string): string {
  return text.length > 60 ? 'text-base sm:text-xl' : 'text-lg sm:text-2xl';
}

/**
 * Layout B with more than one prompt: the bubbles arrive one by one (0.9–1.4s apart), older ones
 * scroll up inside a fixed-height box, then "Claude is typing…" and the reply. Screen readers get
 * the whole thread in order at once; the animated copy is hidden from them.
 */
function ChatThread({ sighting, quotes }: { sighting: Sighting; quotes: string[] }) {
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const delays = useMemo(() => chatDelays(quotes), [quotes]);
  const step = useSteps(delays, run);
  const n = quotes.length;
  const shown = Math.min(step, n);
  const typing = step === n + 1;
  const replied = step >= n + 2;
  const enter = reduce ? false : { opacity: 0, y: 12, scale: 0.96 };
  return (
    <div role="region" aria-label="Your messages to Claude" className="mt-6 sm:mt-8">
      <ol className="sr-only">
        {quotes.map((q, i) => (
          <li key={i}>You: {q}</li>
        ))}
        <li>Claude: {sighting.caption}</li>
      </ol>
      <div aria-hidden="true" style={SCROLL_UP} className="flex h-[clamp(10rem,30dvh,20rem)] flex-col justify-end gap-3 overflow-hidden">
        {quotes.slice(0, shown).map((q, i) => (
          <motion.div key={`${run}-${i}`} initial={enter} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex shrink-0 flex-col items-end">
            <p className={`max-w-[90%] break-words rounded-3xl rounded-br-md bg-fg px-5 py-2.5 font-black leading-tight text-bg ${threadSize(q)}`}>
              <BleepedText text={q} />
            </p>
            <p className="mt-1 text-xs font-bold text-muted">
              Read{i === 0 && readTime(sighting.at) ? <> <time dateTime={sighting.at}>{readTime(sighting.at)}</time></> : null}
            </p>
          </motion.div>
        ))}
        {typing || replied ? (
          <div className="flex shrink-0 flex-col items-start">
            <p className="mb-1 text-xs font-bold text-muted">{typing ? COPY.claudeTyping : 'Claude'}</p>
            {typing ? (
              TYPING_DOTS
            ) : (
              <motion.p
                initial={enter}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="max-w-[85%] rounded-3xl rounded-bl-md bg-panel px-5 py-3 text-xl font-bold leading-snug sm:text-2xl"
              >
                {sighting.caption}
              </motion.p>
            )}
          </div>
        ) : null}
      </div>
      <Replay show={replied} onReplay={() => setRun((r) => r + 1)} />
    </div>
  );
}

/**
 * Layout B with a tally: each prompt arrives as a small sent bubble and is answered by a big block of
 * Claude's tool calls, as wide as its share of the thread's largest, counting up. Then the tally in
 * big type. Older rows scroll up inside a fixed-height box. Screen readers get the thread and the
 * tally at once; the animated copy is hidden from them.
 */
function WorkThread({ entries, tally }: { entries: WorkEntry[]; tally: SightingTally }) {
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const delays = useMemo(() => workDelays(entries.length), [entries.length]);
  const step = useSteps(delays, run);
  const items = 2 * entries.length;
  const shown = Math.min(step, items);
  const done = step > items;
  const max = Math.max(0, ...entries.map((e) => e.toolCalls));
  const enter = reduce ? false : { opacity: 0, y: 12, scale: 0.96 };
  const lines = tallyLines(tally);
  return (
    <div role="region" aria-label={tallyLabel(tally)} className="mt-5 sm:mt-6">
      {entries.length ? (
        <>
          <ol className="sr-only">
            {entries.map((e, i) => (
              <li key={i}>
                You: {e.text}. Claude: {e.toolCalls.toLocaleString('en-US')} tool calls.
              </li>
            ))}
          </ol>
          <div aria-hidden="true" style={SCROLL_UP} className="flex h-[clamp(9rem,23dvh,17rem)] flex-col justify-end gap-2 overflow-hidden">
            {entries.flatMap((e, i) => {
              const rows = [];
              if (shown > 2 * i)
                rows.push(
                  <motion.div key={`${run}-p${i}`} initial={enter} animate={{ opacity: 1, y: 0, scale: 1 }} className="flex shrink-0 justify-end">
                    <p className="max-w-[70%] break-words rounded-2xl rounded-br-md bg-fg px-3.5 py-1.5 text-sm font-black leading-tight text-bg sm:text-base">
                      <BleepedText text={e.text} />
                    </p>
                  </motion.div>,
                );
              if (shown > 2 * i + 1)
                rows.push(
                  <motion.div
                    key={`${run}-w${i}`}
                    initial={reduce ? false : { width: `${Math.min(workWidthPct(e.toolCalls, max), 30)}%`, opacity: 0 }}
                    animate={{ width: `${workWidthPct(e.toolCalls, max)}%`, opacity: 1 }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="flex h-12 min-w-fit shrink-0 flex-col justify-center overflow-hidden whitespace-nowrap rounded-2xl rounded-bl-md bg-panel px-4 sm:h-14"
                  >
                    <span className="text-xl font-black tabular-nums leading-none sm:text-2xl">
                      <span className="mr-2">⚙</span>
                      <CountUp value={e.toolCalls} duration={0.7} /> tool calls
                    </span>
                    <span className="mt-1.5 block h-1.5 w-full rounded-full bg-accent sm:h-2" />
                  </motion.div>,
                );
              return rows;
            })}
          </div>
        </>
      ) : null}
      <div className="relative mt-4">
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: done ? 1 : 0, y: done || reduce ? 0 : 10 }}
          transition={{ duration: reduce ? 0 : 0.4 }}
          className="min-w-0 space-y-1 text-xl font-bold leading-tight sm:text-[1.75rem]"
        >
          <RichText as="p" text={lines[0]} />
          <RichText as="p" text={lines[1]} />
          <RichText as="p" text={lines[2]} className="text-muted" boldClassName="font-black text-fg" />
        </motion.div>
        {entries.length ? (
          // beside the first line, which is short, so the tally never wraps around it
          <div className="sm:absolute sm:right-0 sm:top-0">
            <Replay show={done} onReplay={() => setRun((r) => r + 1)} />
          </div>
        ) : null}
      </div>
      <p className="sr-only">{tallyLabel(tally)}</p>
    </div>
  );
}

/** Layout B: the chat. With a tally: the work thread; else one prompt: a single bubble; more: the thread. */
function Chat({ sighting, headingId }: ClaudeSlideProps) {
  const quotes = useMemo(() => sightingQuotes(sighting), [sighting]);
  const entries = useMemo(() => workEntries(sighting), [sighting]);
  return (
    <div className="min-w-0" style={COLUMN}>
      <Title
        sighting={sighting}
        headingId={headingId}
        className="font-black leading-[0.9] tracking-tight"
        style={titleStyle(sighting.title, 12, 6.5)}
      />
      {sighting.tally ? (
        <Reveal>
          <WorkThread entries={entries} tally={sighting.tally} />
        </Reveal>
      ) : quotes.length > 1 ? (
        <Reveal>
          <ChatThread sighting={sighting} quotes={quotes} />
        </Reveal>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}

/** True while the content, held to the bottom of its box, is too tall for it and cut off at the top. */
function useCutOff() {
  const box = useRef<HTMLDivElement>(null); // must be positioned: offsetTop is measured from it
  const content = useRef<HTMLDivElement>(null);
  const [cutOff, setCutOff] = useState(false);
  useEffect(() => {
    if (!box.current || !content.current) return;
    const observer = new ResizeObserver(() => setCutOff((content.current?.offsetTop ?? 0) < 0));
    observer.observe(box.current);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, []);
  return { box, content, cutOff };
}

/** The terminal's top fade: within the log's top padding, so a whole entry at the top stays readable. */
const LOG_FADE: CSSProperties = {
  maskImage: 'linear-gradient(to bottom, transparent, #000 1.25rem)',
  WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 1.25rem)',
};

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

/**
 * Layout C: the terminal. The panel always wears the ink theme, so its text keeps its contrast.
 * A log of tool calls to "Human", Claude Code style, one per prompt, printed 0.7–1.2s apart and
 * scrolling up in a panel that never changes height while they print; then Claude's caption, and
 * Replay when there is more than one entry. That panel grows into the slide's free space, up to
 * three entries and the punchline; its top edge fades only once something has scrolled out. One
 * prompt: a single entry, at once. On The Trained Human the caption is the punchline: it lands after
 * an extra beat, much bigger than the log. That slide also has a line of its own under the title,
 * which is a little smaller there to leave the panel its height. Never a count.
 */
function Terminal({ sighting, headingId }: ClaudeSlideProps) {
  const reduce = useReducedMotion();
  const quotes = useMemo(() => sightingQuotes(sighting), [sighting]);
  const entries: (string | null)[] = quotes.length ? quotes : [null]; // null: withheld (--no-quotes)
  const n = entries.length;
  const [run, setRun] = useState(0);
  const trained = sighting.type === 'trained-human';
  const delays = useMemo(() => terminalDelays(quotes, trained ? PUNCHLINE_BEAT_MS : 0), [quotes, trained]);
  const step = useSteps(delays, run);
  const shown = Math.min(step, n);
  const done = step > n;
  const enter = reduce ? false : { opacity: 0, y: 8 };
  const { box, content, cutOff } = useCutOff();
  // more than one entry: every box from the slide's column down to the log passes on the free space
  const fill = n > 1 ? 'flex grow flex-col' : '';
  return (
    <div className={`min-w-0 justify-center ${fill}`} style={COLUMN}>
      <Title
        sighting={sighting}
        headingId={headingId}
        className="font-black leading-[0.9] tracking-tight"
        style={titleStyle(sighting.title, trained ? 9.5 : 12, 6.5)}
      />
      {trained ? (
        // sized to the column, so it is always one line
        <Reveal as="p" className="mt-3 text-[min(5.7cqi,1.75rem)] font-bold leading-tight">
          {COPY.trainedHumanLine}
        </Reveal>
      ) : null}
      <Reveal className={`${trained ? 'mt-4 sm:mt-5' : 'mt-6 sm:mt-8'} ${fill} ${n > 1 ? 'max-h-[26rem]' : ''}`}>
        <div role="region" aria-label="Claude's calls to Human" className={fill}>
          <ol className="sr-only">
            {entries.map((q, i) => (
              <li key={i}>Claude called Human. Human replied: {q ?? 'withheld'}</li>
            ))}
            <li>Claude: {sighting.caption}</li>
          </ol>
          <div aria-hidden="true" style={themeVars('ink') as CSSProperties} className={`overflow-hidden rounded-2xl bg-bg text-fg shadow-2xl ${fill}`}>
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-3 w-3 rounded-full bg-line" />
              ))}
              <span className="ml-2 font-mono text-xs text-muted">claude — zsh</span>
            </div>
            <div
              ref={box}
              style={cutOff ? LOG_FADE : undefined}
              className={`relative flex flex-col justify-end overflow-hidden px-5 py-5 font-mono sm:px-7 sm:py-6 ${n > 1 ? 'h-36 grow' : ''}`}
            >
              <div ref={content} className="flex shrink-0 flex-col gap-3.5">
                {entries.slice(0, shown).map((q, i) => (
                  <motion.div key={`${run}-${i}`} initial={enter} animate={{ opacity: 1, y: 0 }} className="shrink-0 leading-snug">
                    <p className="text-base font-bold sm:text-lg">
                      <span className="mr-2 text-accent">⏺</span>Human(…)
                    </p>
                    <p className={`flex break-words ${q && q.length > 60 ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'}`}>
                      <span className="mr-3 shrink-0 pl-1 text-muted">⎿</span>
                      <span className="min-w-0 font-bold">{q ? <>“<BleepedText text={q} />”</> : <span className="opacity-80">[withheld]</span>}</span>
                    </p>
                  </motion.div>
                ))}
                {trained ? (
                  // one entry: the panel has no fixed height, so the line holds its place while it waits
                  done || n === 1 ? (
                    <motion.p
                      key={`${run}-punchline`}
                      initial={reduce ? false : { opacity: 0, scale: 0.8 }}
                      animate={done ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.8 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                      className="shrink-0 origin-left break-words text-4xl font-black leading-tight sm:text-5xl"
                    >
                      <span className="mr-3 text-accent">✻</span>
                      {sighting.caption}
                      <Cursor />
                    </motion.p>
                  ) : null
                ) : done ? (
                  <motion.p initial={enter} animate={{ opacity: 1, y: 0 }} className="shrink-0 break-words text-base leading-snug text-muted sm:text-lg">
                    <span className="mr-2">✻</span>
                    {sighting.caption}
                    <Cursor />
                  </motion.p>
                ) : null}
              </div>
            </div>
          </div>
          {n > 1 ? <Replay show={done} onReplay={() => setRun((r) => r + 1)} /> : null}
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
