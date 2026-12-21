/**
 * The Graveyard: one to three tombstones under a moon, each engraved with an offense's stat (its
 * number huge, counting up) and linking to #charge-{id}. "RIP" and the buttons are the only other
 * words; a sampled stat keeps its * and the footnote. The stones rise out of the ground one after the
 * other, each number counting up as its stone lands, then a ghost looks out from behind the first.
 * Reduced motion: everything there from the start.
 *
 * The scene fills the slide. Sizes are container units, so the stones fit any window: --ground is the
 * front ground's height and --room what is left for the stones under the deck's header. Landscape
 * puts the stones in a line; portrait staggers them over two rows.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useState, type CSSProperties } from 'react';
import type { ShameItem } from '../../../api/types';
import { chargeAnchorId } from '../../../lib/charges';
import { COPY } from '../../../lib/copy';
import { chiefMourned, engraving, GRAVE_COLOURS as C, graveyardHeading } from '../../../lib/graveyard';
import { Footnote } from '../../evidence/Footnote';
import { CountUpText } from '../../motion/CountUp';
import { SlideHeading } from '../parts';
import { PRIMARY, SECONDARY } from '../styles';

const COMPACT = '!px-4 !py-2 !text-sm';

/** seconds: the first stone, then one every STEP; RISE is how long one takes */
const START = 0.45;
const STEP = 0.45;
const RISE = 0.7;

/** Outlines in a 100 × 125 box: round, shouldered, pointed. */
const SHAPES = [
  'M4 125V48C4 20 24 3 50 3S96 20 96 48V125Z',
  'M4 125V30Q4 25 9 25H16C20 11 33 3 50 3S80 11 84 25H91Q96 25 96 30V125Z',
  'M4 125V38C4 18 26 11 50 3 74 11 96 18 96 38V125Z',
];
const CRACKS = ['M96 86 88 91 91 99 85 106', 'M4 88 12 93 9 101 15 107', 'M96 80 89 85 92 92 87 97'];
const TILTS = [-3, 2.5, -2];

/** Where a stone stands: its centre (% of the width), its width, and the row it is in. */
interface Spot {
  row: 'back' | 'front';
  portrait: { x: number; w: string };
  landscape: { x: number; w: string };
}
interface Plot {
  /** how far the back row's ground is above the front's, as a share of --room */
  rise: { portrait: number; landscape: number };
  moon: { portrait: number; landscape: number };
  spots: Spot[];
}

/** Width, capped so the stone (4:5) is at most `tall` of the room high. */
const width = (cqw: number, tall: number) => `min(${cqw}cqw, calc(var(--room) * ${(tall * 0.8).toFixed(3)}))`;

const PLOTS: Record<1 | 2 | 3, Plot> = {
  1: {
    rise: { portrait: 0.12, landscape: 0.08 },
    moon: { portrait: 68, landscape: 70 },
    spots: [{ row: 'front', portrait: { x: 50, w: width(84, 0.85) }, landscape: { x: 50, w: width(60, 0.96) } }],
  },
  2: {
    rise: { portrait: 0.49, landscape: 0.06 },
    moon: { portrait: 68, landscape: 50 },
    spots: [
      { row: 'back', portrait: { x: 35, w: width(60, 0.46) }, landscape: { x: 29, w: width(38, 0.86) } },
      { row: 'front', portrait: { x: 63, w: width(62, 0.48) }, landscape: { x: 71, w: width(38, 0.88) } },
    ],
  },
  3: {
    rise: { portrait: 0.49, landscape: 0.06 },
    moon: { portrait: 50, landscape: 34 },
    spots: [
      { row: 'back', portrait: { x: 26, w: width(45, 0.46) }, landscape: { x: 18.5, w: width(28, 0.76) } },
      { row: 'back', portrait: { x: 74, w: width(45, 0.46) }, landscape: { x: 50, w: width(28, 0.76) } },
      { row: 'front', portrait: { x: 50, w: width(58, 0.48) }, landscape: { x: 81.5, w: width(28, 0.78) } },
    ],
  },
};

const STARS: [x: number, y: number, size: number][] = [
  [6, 16, 4], [15, 11, 3], [27, 17, 3], [44, 12, 4], [58, 18, 3], [66, 11, 3], [79, 14, 4], [90, 19, 3], [95, 30, 4], [3, 34, 3],
];

/** True once `seconds` have passed, or at once when there is nothing to wait for. */
function useAfter(seconds: number, now: boolean): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (now) return;
    const t = setTimeout(() => setDone(true), seconds * 1000);
    return () => clearTimeout(t);
  }, [seconds, now]);
  return now || done;
}

const sampledOf = (item: ShameItem) => item.basis === 'sample' && !!item.footnote;
const landsAt = (index: number) => START + index * STEP + RISE;

/** x and width for both orientations, read by AT. */
const place = (spot: Spot) =>
  ({
    '--px': `${spot.portrait.x}%`,
    '--pw': spot.portrait.w,
    '--lx': `${spot.landscape.x}%`,
    '--lw': spot.landscape.w,
  }) as CSSProperties;
const AT = 'absolute left-[var(--px)] w-[var(--pw)] -translate-x-1/2 landscape:left-[var(--lx)] landscape:w-[var(--lw)]';

function Ghost({ delay, reduce }: { delay: number; reduce: boolean }) {
  return (
    <motion.svg
      aria-hidden="true"
      viewBox="0 0 40 52"
      className="absolute left-[72%] top-[-9%] w-[26%]"
      initial={reduce ? false : { x: '-55%', y: '60%', rotate: -10 }}
      animate={{ x: 0, y: 0, rotate: 14 }}
      transition={{ delay, type: 'spring', stiffness: 170, damping: 11 }}
    >
      <path d="M3 52V20C3 9 10 2 20 2S37 9 37 20V52L31 46 25 52 20 46 14 52 9 46Z" fill={C.ghost} />
      <ellipse cx="19" cy="18" rx="2.8" ry="4" fill={C.engraving} />
      <ellipse cx="29" cy="18" rx="2.8" ry="4" fill={C.engraving} />
      <ellipse cx="24" cy="28" rx="3" ry="3.6" fill={C.engraving} />
    </motion.svg>
  );
}

function Tombstone({ item, index, spot, ghostAt, reduce }: { item: ShameItem; index: number; spot: Spot; ghostAt?: number; reduce: boolean }) {
  const landed = useAfter(landsAt(index), reduce);
  const { lead, words, leadSize, wordsSize } = engraving(item.stat);
  const sampled = sampledOf(item) && <span aria-hidden="true">*</span>;
  const tilt = TILTS[index % TILTS.length];
  return (
    <div className={`${AT} bottom-0`} style={place(spot)}>
      <motion.div
        className="relative -mb-[5%] origin-bottom"
        initial={reduce ? false : { y: '115%', rotate: tilt * -2 }}
        animate={{ y: 0, rotate: tilt }}
        transition={{ delay: START + index * STEP, duration: RISE, ease: [0.3, 1.35, 0.5, 1] }}
      >
        {ghostAt !== undefined && <Ghost delay={ghostAt} reduce={reduce} />}
        <a
          href={`#${chargeAnchorId(item.id)}`}
          className="focus-ring group relative block aspect-[4/5] w-full rounded-t-[45%] [container-type:inline-size]"
        >
          <svg aria-hidden="true" viewBox="0 0 100 125" className="absolute inset-0 h-full w-full overflow-visible">
            <path d={SHAPES[index % SHAPES.length]} transform="translate(5 1)" fill={C.edge} />
            <path d={SHAPES[index % SHAPES.length]} fill={C.stone} />
            <path
              d={SHAPES[index % SHAPES.length]}
              transform="translate(5 5.5) scale(0.9 0.96)"
              fill="none"
              stroke={C.edge}
              strokeWidth="1"
            />
            <path d={CRACKS[index % CRACKS.length]} fill="none" stroke={C.edge} strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
          <span
            className="absolute inset-x-0 bottom-[14%] top-[9%] flex flex-col items-center text-center font-black"
            style={{ color: C.engraving, textShadow: `0 0.03em 0 ${C.lip}` }}
          >
            <span aria-hidden="true" className="pl-[0.2em] text-[9cqw] leading-none tracking-[0.2em]">
              RIP
            </span>
            <span className="my-auto flex flex-col items-center pt-[3cqw]">
              {lead && (
                <span className="whitespace-nowrap leading-[0.9] tracking-tighter tabular-nums" style={{ fontSize: `${leadSize}cqw` }}>
                  {landed ? (
                    <CountUpText text={lead} />
                  ) : (
                    <>
                      <span aria-hidden="true">0</span>
                      <span className="sr-only">{lead}</span>
                    </>
                  )}
                </span>
              )}{' '}
              <span
                className="mt-[2cqw] max-w-[80cqw] text-balance leading-[0.98] tracking-tight underline-offset-4 group-hover:underline"
                style={{ fontSize: `${wordsSize}cqw` }}
              >
                {words}
                {sampled}
              </span>
            </span>
          </span>
        </a>
      </motion.div>
    </div>
  );
}

/** A strip of ground with grass along its top and a mound of dug earth at the foot of each stone. */
function Ground({ colour, spots, className }: { colour: string; spots: Spot[]; className: string }) {
  const id = useId();
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-0 ${className}`} style={{ backgroundColor: colour }}>
      <svg className="absolute inset-x-0 -top-[17px] h-[18px] w-full">
        <defs>
          <pattern id={id} width="74" height="18" patternUnits="userSpaceOnUse">
            <path d="M0 18 3 8 7 18 12 4 15 18 21 11 23 18H38L41 10 45 18 51 6 53 18 60 12 62 18Z" fill={colour} />
          </pattern>
        </defs>
        <rect width="100%" height="18" fill={`url(#${id})`} />
      </svg>
      {spots.map((spot, i) => (
        <div key={i} className={`${AT} top-0`} style={place(spot)}>
          <div className="-mx-[9%] -mt-[4%] aspect-[11/1] rounded-[50%]" style={{ backgroundColor: colour }} />
        </div>
      ))}
    </div>
  );
}

function Bat({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 60 26" className={`absolute ${className}`}>
      <path d="M30 9 27 4 26 9C20 2 10 1 1 5 8 8 9 13 9 18 14 14 19 15 22 20 25 17 28 19 30 24 32 19 35 17 38 20 41 15 46 14 51 18 51 13 52 8 59 5 50 1 40 2 34 9L33 4Z" fill={C.ground} />
    </svg>
  );
}

function Sky({ moon }: { moon: Plot['moon'] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {STARS.map(([x, y, size]) => (
        <span key={x} className="absolute rounded-full bg-fg" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }} />
      ))}
      <div
        className="absolute left-[var(--px)] top-[5rem] w-[min(44cqw,30cqh)] -translate-x-1/2 landscape:left-[var(--lx)] landscape:w-[34cqh]"
        style={{ '--px': `${moon.portrait}%`, '--lx': `${moon.landscape}%` } as CSSProperties}
      >
        <svg viewBox="0 0 100 100" className="w-full">
          <circle cx="50" cy="50" r="50" fill={C.moon} />
          <circle cx="68" cy="30" r="9" fill={C.crater} />
          <circle cx="30" cy="58" r="12" fill={C.crater} />
          <circle cx="60" cy="74" r="6" fill={C.crater} />
        </svg>
        <Bat className="left-[8%] top-[16%] w-[44%] -rotate-6" />
        <Bat className="-right-[22%] top-[34%] w-[30%] rotate-12" />
      </div>
    </div>
  );
}

export function GraveyardSlide({ stones, onShare, headingId }: { stones: ShameItem[]; onShare(item: ShameItem): void; headingId: string }) {
  const reduce = !!useReducedMotion();
  const plot = PLOTS[Math.min(3, Math.max(1, stones.length)) as 1 | 2 | 3];
  const chief = chiefMourned(stones);
  const last = landsAt(stones.length - 1);
  const buried = stones.map((item, index) => ({ item, index, spot: plot.spots[index] }));
  const row = (name: Spot['row']) => buried.filter((b) => b.spot.row === name);
  const stone = (b: (typeof buried)[number]) => (
    <Tombstone key={b.item.id} {...b} ghostAt={b.index === 0 ? last + 0.7 : undefined} reduce={reduce} />
  );
  return (
    <div
      className="absolute inset-0 overflow-hidden bg-bg [--ground:9.5rem] [--room:calc(100cqh-var(--ground)-5.5rem)] [container-type:size] landscape:[--ground:min(7.5rem,27cqh)]"
      style={{ '--pr': plot.rise.portrait, '--lr': plot.rise.landscape } as CSSProperties}
    >
      <SlideHeading id={headingId} className="sr-only">
        {graveyardHeading(stones)}
      </SlideHeading>
      <Sky moon={plot.moon} />
      <div className="absolute inset-x-0 bottom-[calc(var(--ground)+var(--room)*var(--pr))] landscape:bottom-[calc(var(--ground)+var(--room)*var(--lr))]">
        {row('back').map(stone)}
      </div>
      <Ground
        colour={C.hill}
        spots={row('back').map((b) => b.spot)}
        className="h-[calc(var(--ground)+var(--room)*var(--pr))] landscape:h-[calc(var(--ground)+var(--room)*var(--lr))]"
      />
      <div className="absolute inset-x-0 bottom-[var(--ground)]">{row('front').map(stone)}</div>
      <Ground colour={C.ground} spots={row('front').map((b) => b.spot)} className="h-[var(--ground)]" />
      <motion.div
        className="absolute inset-x-0 bottom-[4.25rem] flex flex-col items-center gap-2 px-4 landscape:bottom-6"
        initial={reduce ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: last + 0.3, type: 'spring', stiffness: 260, damping: 24 }}
      >
        {stones.some(sampledOf) && <Footnote text={COPY.sampleNote} marker className="text-center" />}
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => onShare(chief)} aria-label={`Share: ${chief.title}`} className={`${PRIMARY} ${COMPACT}`}>
            {COPY.brag} <span aria-hidden="true">→</span>
          </button>
          <a href={`#${chargeAnchorId(chief.id)}`} className={`${SECONDARY} ${COMPACT}`}>
            The paper trail
          </a>
        </div>
      </motion.div>
    </div>
  );
}
