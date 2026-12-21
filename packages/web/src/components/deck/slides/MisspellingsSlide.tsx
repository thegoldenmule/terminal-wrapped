/**
 * "Don't worry." The words the user misspells to Claude, as a word cloud, then the reassurance,
 * then an achievement for them.
 * No counts: the words are only sized by them. The layout is `lib/wordCloud.ts`, fitted to the
 * box the slide gives it and measured in the page's own font, so it is the same on every load.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Misspelling } from '../../../api/types';
import { COPY } from '../../../lib/copy';
import { CLOUD_COLOURS, REWARD_GOLD } from '../../../lib/palette';
import { layoutCloud, type Measure } from '../../../lib/wordCloud';
import { Reveal, SlideHeading } from '../parts';

/** Smaller than this and a word is texture, not a word. */
const MIN_PX = 18;
const MAX_PX = 150;
/** The words start after this long, and all are in within POP_IN_S more, however many there are. */
const CLOUD_START_S = 0.3;
const POP_IN_S = 0.9;
/** The achievement waits until the words and the text have settled and been looked at for a moment. */
const ACHIEVEMENT_AT_S = CLOUD_START_S + POP_IN_S + 1.5;

interface CloudBox {
  width: number;
  height: number;
  font: string;
}

/** Ink boxes from a canvas, in the font the words will be drawn in. */
function canvasMeasure(font: string): Measure {
  const ctx = document.createElement('canvas').getContext('2d');
  return (word, weight) => {
    if (!ctx) return { width: word.length * 0.65, ascent: 0.78, descent: 0.24 };
    ctx.font = `${weight} 100px ${font}`;
    const m = ctx.measureText(word);
    return { width: m.width / 100, ascent: m.actualBoundingBoxAscent / 100, descent: m.actualBoundingBoxDescent / 100 };
  };
}

function WordCloud({ words }: { words: Misspelling[] }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<CloudBox | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const next = { width: el.clientWidth, height: el.clientHeight, font: getComputedStyle(el).fontFamily };
      setBox((b) => (b && b.width === next.width && b.height === next.height && b.font === next.font ? b : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const placed = useMemo(
    () =>
      box
        ? layoutCloud(words, {
            width: box.width,
            height: box.height,
            minSize: MIN_PX,
            maxSize: MAX_PX,
            colours: CLOUD_COLOURS.length,
            measure: canvasMeasure(box.font),
          })
        : [],
    [words, box],
  );

  return (
    <div ref={ref} className="min-h-0 w-full flex-1">
      <p className="sr-only">
        {COPY.misspellingsAlt} {words.map((w) => w.word).join(', ')}.
      </p>
      {box && (
        <svg aria-hidden="true" width={box.width} height={box.height} className="block overflow-visible">
          {placed.map((p, i) => (
            <g key={p.word} data-cloud-word={p.word} transform={`translate(${p.x} ${p.y})${p.upright ? ' rotate(-90)' : ''}`}>
              <motion.text
                textAnchor="middle"
                fontSize={p.size}
                fontWeight={p.weight}
                fill={CLOUD_COLOURS[p.colour]}
                initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={
                  reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 20, delay: CLOUD_START_S + (POP_IN_S * i) / placed.length }
                }
              >
                {p.word}
              </motion.text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

function Trophy() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="h-[62%] w-[62%]" fill={REWARD_GOLD}>
      <path d="M9 7H4.5v3.5a6 6 0 0 0 6 6M23 7h4.5v3.5a6 6 0 0 1-6 6" fill="none" stroke={REWARD_GOLD} strokeWidth="2.5" />
      <path d="M8 3h16v9.5a8 8 0 0 1-16 0ZM14 19h4v5h-4ZM9 24h14v4.5H9Z" />
      <path d="m16 6 1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5Z" fill="var(--bg)" />
    </svg>
  );
}

/** Pops in last and stays. It is laid out from the start, so nothing moves when it arrives. */
function Achievement() {
  const reduce = useReducedMotion();
  return (
    <motion.div
      data-achievement
      className="mt-3 flex w-fit max-w-full items-center gap-3 rounded-2xl py-2 pl-2.5 pr-5 text-bg sm:mt-6 lg:mt-8 lg:gap-4 lg:py-3 lg:pl-3.5 lg:pr-7"
      style={{ backgroundColor: REWARD_GOLD }}
      initial={reduce ? false : { opacity: 0, scale: 0.3, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={
        reduce
          ? { duration: 0 }
          : { type: 'spring', stiffness: 380, damping: 15, delay: ACHIEVEMENT_AT_S, opacity: { duration: 0.12, delay: ACHIEVEMENT_AT_S } }
      }
    >
      <motion.span
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-bg lg:h-16 lg:w-16"
        initial={reduce ? false : { rotate: -35 }}
        animate={{ rotate: 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 7, delay: ACHIEVEMENT_AT_S + 0.1 }}
      >
        <Trophy />
      </motion.span>
      <p className="min-w-0 leading-tight">
        <span className="block text-[0.9375rem] font-semibold lg:text-lg">{COPY.achievementUnlocked}</span>{' '}
        <span className="block text-[1.625rem] font-black leading-none tracking-tight lg:text-4xl lg:leading-none">{COPY.achievementName}</span>
      </p>
    </motion.div>
  );
}

export function MisspellingsSlide({ words, headingId }: { words: Misspelling[]; headingId: string }) {
  return (
    // On a phone the slide is full: it starts right under the header and the gaps are small, so the cloud stays large.
    <div className="-mt-3 grid items-center gap-3 sm:mt-0 sm:gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
      <div className="flex h-[max(13rem,min(54dvh,calc(100dvh-24.5rem)))] flex-col gap-2 sm:h-[max(13rem,min(50dvh,calc(100dvh-30rem)))] lg:h-[calc(100dvh-12rem)] lg:gap-3">
        <Reveal as="p" className="text-[0.9375rem] font-semibold leading-tight lg:text-lg lg:leading-tight">
          {COPY.misspellingsSource}
        </Reveal>
        <WordCloud words={words} />
      </div>
      <div>
        <SlideHeading id={headingId}>
          <Reveal as="span" className="block text-[clamp(3rem,min(15vw,11vh),6rem)] font-black leading-[0.9] tracking-tighter lg:text-[clamp(3rem,min(7.4vw,16vh),6.5rem)]">
            {COPY.misspellingsTitle}
          </Reveal>{' '}
          <Reveal as="span" className="mt-2 block text-[clamp(1.5rem,min(8vw,4.5vh),2.75rem)] font-bold leading-[1.1] tracking-tight sm:mt-4 lg:mt-6 lg:text-[clamp(1.5rem,min(3vw,6vh),2.75rem)]">
            {COPY.misspellingsLine}
          </Reveal>
        </SlideHeading>
        <Achievement />
      </div>
    </div>
  );
}
