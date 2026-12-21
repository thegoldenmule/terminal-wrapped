/**
 * "Don't worry." The words the user misspells to Claude, as a word cloud, then the reassurance,
 * then an achievement for them, slapped onto the cloud like a sticker.
 * No counts: the words are only sized by them. The layout is `lib/wordCloud.ts`, fitted to the
 * box the slide gives it and measured in the page's own font, so it is the same on every load.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Misspelling } from '../../../api/types';
import { cloudWithBadge, type Spot } from '../../../lib/badgeSpot';
import { COPY } from '../../../lib/copy';
import { CLOUD_COLOURS, REWARD_GOLD } from '../../../lib/palette';
import { ACHIEVEMENT_POST } from '../../../lib/linkedInShare';
import type { Measure } from '../../../lib/wordCloud';
import { LinkedInShareLink, Reveal, SlideHeading } from '../parts';
import { BUTTON } from '../styles';

/** Smaller than this and a word is texture, not a word. */
const MIN_PX = 18;
const MAX_PX = 150;
/** The words start after this long, and all are in within POP_IN_S more, however many there are. */
const CLOUD_START_S = 0.3;
const POP_IN_S = 0.9;
/** The achievement waits until the words and the text have settled and been looked at for a moment. */
const ACHIEVEMENT_AT_S = CLOUD_START_S + POP_IN_S + 1.5;
/** How the achievement sits, how it is held just before it is slapped on (degrees), and its ink outline. */
const BADGE_ANGLE = -6;
const BADGE_HELD_ANGLE = 7;
const BADGE_EDGE_PX = 5;

interface CloudBox {
  width: number;
  height: number;
  font: string;
  /** the achievement, before it is turned */
  badge: { width: number; height: number };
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
  const badgeRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<CloudBox | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const badge = badgeRef.current;
    if (!el || !badge) return;
    const read = () => {
      const next = { width: el.clientWidth, height: el.clientHeight, font: getComputedStyle(el).fontFamily, badge: { width: badge.offsetWidth, height: badge.offsetHeight } };
      setBox((b) => (b && JSON.stringify(b) === JSON.stringify(next) ? b : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    observer.observe(badge);
    return () => observer.disconnect();
  }, []);

  const { placed, spot } = useMemo(
    () =>
      box
        ? cloudWithBadge(
            words,
            {
              width: box.width,
              height: box.height,
              minSize: MIN_PX,
              maxSize: MAX_PX,
              colours: CLOUD_COLOURS.length,
              measure: canvasMeasure(box.font),
            },
            { ...box.badge, angle: BADGE_ANGLE, edge: BADGE_EDGE_PX },
          )
        : { placed: [], spot: null },
    [words, box],
  );

  return (
    <div ref={ref} className="relative min-h-0 w-full flex-1">
      <p className="sr-only">
        {COPY.misspellingsAlt} {words.map((w) => w.word).join(', ')}.
      </p>
      {box && (
        <motion.svg
          aria-hidden="true"
          width={box.width}
          height={box.height}
          className="block overflow-visible"
          // the cloud flinches when the achievement lands on it
          initial={false}
          animate={reduce ? undefined : { x: [0, -6, 5, -3, 2, 0], y: [0, 5, -3, 2, 0, 0], rotate: [0, -0.8, 0.6, -0.3, 0, 0] }}
          transition={reduce ? undefined : { duration: 0.45, delay: ACHIEVEMENT_AT_S + 0.08 }}
        >
          {placed.map((p, i) => (
            <g key={p.word} data-cloud-word={p.word} transform={`translate(${p.x} ${p.y})${p.upright ? ' rotate(-90)' : ''}`}>
              <motion.text
                textAnchor="middle"
                // without it Firefox takes the wrong weight at some sizes, and garbles those words in the slide's image
                textRendering="geometricPrecision"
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
        </motion.svg>
      )}
      <Achievement ref={badgeRef} spot={spot} />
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

/**
 * The achievement: a sticker on the cloud, turned a few degrees. Covering a few small words is the
 * point, never the biggest (`lib/badgeSpot.ts`); the ink edge and the shadow keep it clear of them.
 * It lands last and stays. Until then taps go through it and Tab skips its link.
 */
function Achievement({ ref, spot }: { ref: RefObject<HTMLDivElement | null>; spot: Spot | null }) {
  const reduce = useReducedMotion();
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setLanded(true), ACHIEVEMENT_AT_S * 1000);
    return () => window.clearTimeout(t);
  }, []);
  const live = landed || !!reduce;
  return (
    <motion.div
      ref={ref}
      data-achievement
      data-no-advance
      className={`absolute w-max rounded-2xl p-3 text-bg lg:rounded-3xl lg:p-4 ${live ? '' : 'pointer-events-none'}`}
      style={{
        // the spot is its middle, which it also turns about
        left: spot?.x ?? 0,
        top: spot?.y ?? 0,
        x: '-50%',
        y: '-50%',
        backgroundColor: REWARD_GOLD,
        boxShadow: `0 0 0 ${BADGE_EDGE_PX}px var(--bg), 0 22px 45px 8px rgba(0, 0, 0, 0.85)`,
      }}
      initial={reduce ? false : { opacity: 0, scale: 1.9, rotate: BADGE_HELD_ANGLE }}
      animate={{ opacity: 1, scale: 1, rotate: BADGE_ANGLE }}
      transition={
        reduce
          ? { duration: 0 }
          : { type: 'spring', stiffness: 480, damping: 16, delay: ACHIEVEMENT_AT_S, opacity: { duration: 0.08, delay: ACHIEVEMENT_AT_S } }
      }
    >
      <div className="flex items-center gap-3 lg:gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-bg lg:h-20 lg:w-20">
          <Trophy />
        </span>
        <p className="whitespace-nowrap pr-1 leading-tight lg:pr-2">
          <span className="block text-base font-semibold lg:text-xl">{COPY.achievementUnlocked}</span>{' '}
          <span className="block text-[2rem] font-black leading-none tracking-tight lg:text-5xl lg:leading-none">{COPY.achievementName}</span>
        </p>
      </div>
      <LinkedInShareLink
        text={ACHIEVEMENT_POST}
        tabIndex={live ? undefined : -1}
        // the focus ring takes --fg, which would vanish on gold: ink here
        className={`${BUTTON} live-only mt-2.5 min-h-[2.875rem] w-full bg-bg !py-2 [--fg:var(--bg)] hover:scale-[1.03] lg:mt-3 lg:min-h-12 lg:text-lg`}
        style={{ color: REWARD_GOLD }}
      />
    </motion.div>
  );
}

export function MisspellingsSlide({ words, headingId }: { words: Misspelling[]; headingId: string }) {
  return (
    // On a phone the slide is full: it starts right under the header and the gaps are small, so the cloud stays large.
    <div className="-mt-3 grid items-center gap-3 sm:mt-0 sm:gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
      <div className="flex h-[max(16rem,min(64dvh,calc(100dvh-19.75rem)))] flex-col gap-2 sm:h-[max(16rem,min(62dvh,calc(100dvh-26rem)))] lg:h-[calc(100dvh-12rem)] lg:gap-3">
        <Reveal as="p" className="relative z-10 text-[0.9375rem] font-semibold leading-tight lg:text-lg lg:leading-tight">
          {COPY.misspellingsSource}
        </Reveal>
        <WordCloud words={words} />
      </div>
      {/* above the achievement's shadow, which reaches this far on a phone */}
      <SlideHeading id={headingId} className="relative">
        <Reveal as="span" className="block text-[clamp(3rem,min(15vw,11vh),6rem)] font-black leading-[0.9] tracking-tighter lg:text-[clamp(3rem,min(7.4vw,16vh),6.5rem)]">
          {COPY.misspellingsTitle}
        </Reveal>{' '}
        <Reveal as="span" className="mt-2 block text-[clamp(1.5rem,min(8vw,4.5vh),2.75rem)] font-bold leading-[1.1] tracking-tight sm:mt-4 lg:mt-6 lg:text-[clamp(1.5rem,min(3vw,6vh),2.75rem)]">
          {COPY.misspellingsLine}
        </Reveal>
      </SlideHeading>
    </div>
  );
}
