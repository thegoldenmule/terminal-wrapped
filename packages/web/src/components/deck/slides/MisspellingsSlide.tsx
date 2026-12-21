/**
 * "Don't worry." The words the user misspells to Claude, as a word cloud, then the reassurance.
 * No counts: the words are only sized by them. The layout is `lib/wordCloud.ts`, fitted to the
 * box the slide gives it and measured in the page's own font, so it is the same on every load.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Misspelling } from '../../../api/types';
import { COPY } from '../../../lib/copy';
import { CLOUD_COLOURS } from '../../../lib/palette';
import { layoutCloud, type Measure } from '../../../lib/wordCloud';
import { Reveal, SlideHeading } from '../parts';

/** Smaller than this and a word is texture, not a word. */
const MIN_PX = 18;
const MAX_PX = 150;
/** All the words are in within this long, however many there are. */
const POP_IN_S = 0.9;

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
    <div ref={ref} className="h-[min(50dvh,calc(100dvh-22rem))] w-full lg:h-[calc(100dvh-13rem)]">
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
                  reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 20, delay: 0.3 + (POP_IN_S * i) / placed.length }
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

export function MisspellingsSlide({ words, headingId }: { words: Misspelling[]; headingId: string }) {
  return (
    <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-12">
      <WordCloud words={words} />
      <SlideHeading id={headingId}>
        <Reveal as="span" className="block text-[clamp(3rem,min(15vw,11vh),6rem)] font-black leading-[0.9] tracking-tighter lg:text-[clamp(3rem,min(7.4vw,16vh),6.5rem)]">
          {COPY.misspellingsTitle}
        </Reveal>{' '}
        <Reveal as="span" className="mt-4 block text-[clamp(1.5rem,min(8vw,4.5vh),2.75rem)] font-bold leading-[1.1] tracking-tight lg:mt-6 lg:text-[clamp(1.5rem,min(3vw,6vh),2.75rem)]">
          {COPY.misspellingsLine}
        </Reveal>
      </SlideHeading>
    </div>
  );
}
