/**
 * Vibe Coding Best Practices as a checklist: a paper sheet lists the wrapped year's practices the user already
 * follows (lib/practices.ts). One by one each practice appears, a green tick draws in its box, and
 * the user's own number lands beside it as a rubber stamp (count-up; each stamp links to
 * #charge-{id}). A crossed-out one gets a red ✗ and a red line through its text instead, and comes
 * last. "Fully compliant." is the punchline beside it, then "Brag about this" and the paper
 * trail. Reduced motion: everything at once, already ticked and crossed out. No receipt, no share line.
 */

import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import type { ShameItem } from '../../../api/types';
import { chargeAnchorId, splitStat } from '../../../lib/charges';
import { COPY } from '../../../lib/copy';
import { themeVars, TICK_GREEN } from '../../../lib/palette';
import { CROSS_RED, type Practice } from '../../../lib/practices';
import { Footnote } from '../../evidence/Footnote';
import { CountUpText } from '../../motion/CountUp';
import { SlideHeading } from '../parts';
import { PRIMARY, SECONDARY } from '../styles';

const PAPER = themeVars('paper') as CSSProperties;
const COMPACT = 'px-3.5 py-2 text-sm sm:px-6 sm:py-3 sm:text-base';

/** Two lines either way: "2026" and "2025–26" at full size, "Nov 2025 – Feb 2026" (a custom period) smaller. */
const TITLE = 'text-[clamp(1.4rem,min(7.2vw,6.4vh),3.25rem)]';
const TITLE_LONG = 'text-[clamp(1.2rem,min(5.4vw,5vh),2.25rem)]';

/** seconds: the first practice, then one every STEP; the tick (or ✗ and line) and the stamp follow inside a step */
const START = 0.55;
const STEP = 0.6;
const MARK_AT = 0.2;
const STAMP_AT = 0.55;

const sampledOf = (item: ShameItem) => item.basis === 'sample' && !!item.footnote;

const EASE: [number, number, number, number] = [0.65, 0, 0.35, 1];
const TICK = ['M8 17 L14.5 24 L30 3'];
const CROSS = ['M6 9 L23 26', 'M24 7 L5 27'];

/** The practice's box, marked with thick strokes drawn one after the other: a green tick, or a red ✗. */
function Mark({ crossedOut, delay, reduce }: { crossedOut: boolean; delay: number; reduce: boolean }) {
  const strokes = crossedOut ? CROSS : TICK;
  const duration = 0.3 / strokes.length;
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" className="w-full overflow-visible">
      <rect x="2" y="5" width="25" height="25" rx="5" stroke="currentColor" strokeWidth="3" />
      {strokes.map((d, i) => {
        const at = delay + i * duration;
        return (
          <motion.path
            key={d}
            d={d}
            stroke={crossedOut ? CROSS_RED : TICK_GREEN}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduce ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ pathLength: { delay: at, duration, ease: EASE }, opacity: { delay: at, duration: 0.01 } }}
          />
        );
      })}
    </svg>
  );
}

const LINE: CSSProperties = {
  backgroundImage: `linear-gradient(${CROSS_RED}, ${CROSS_RED})`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: '0 58%',
  WebkitBoxDecorationBreak: 'clone',
  boxDecorationBreak: 'clone',
};

/** A thick red line across the text, drawn left to right behind the letters so they stay readable. */
function CrossedOut({ children, delay, reduce }: { children: ReactNode; delay: number; reduce: boolean }) {
  return (
    <>
      <motion.span
        style={LINE}
        className="-mx-1 px-1"
        initial={reduce ? false : { backgroundSize: '0% 0.2em' }}
        animate={{ backgroundSize: '100% 0.2em' }}
        transition={{ delay, duration: 0.35, ease: EASE }}
      >
        {children}
      </motion.span>
      <span className="sr-only">, crossed out</span>
    </>
  );
}

/** The user's number, stamped: double red border, slightly crooked. Links to the paper trail. */
function Stamp({ item, delay, reduce }: { item: ShameItem; delay: number; reduce: boolean }) {
  const { lead, rest } = splitStat(item.stat);
  const sampled = sampledOf(item);
  const tilt = -6;
  return (
    <motion.a
      href={`#${chargeAnchorId(item.id)}`}
      initial={reduce ? false : { opacity: 0, scale: 2.4, rotate: tilt - 14 }}
      animate={{ opacity: 1, scale: 1, rotate: tilt }}
      transition={{ delay, type: 'spring', stiffness: 520, damping: 22 }}
      className="focus-ring inline-flex max-w-full items-baseline gap-1.5 whitespace-nowrap rounded-md border-[5px] border-double border-accent px-1.5 py-0.5 font-black sm:px-2 sm:py-1 uppercase leading-none text-accent"
    >
      {lead ? (
        <>
          <span className="text-xl tabular-nums tracking-tight sm:text-[2rem]">
            <CountUpText text={lead} delay={reduce ? 0 : delay} />
            {sampled && <span aria-hidden="true">*</span>}
          </span>
          {rest && <span className="text-xs tracking-wide sm:text-sm">{rest}</span>}
        </>
      ) : (
        <span className="text-sm tracking-wide">
          {item.stat}
          {sampled && <span aria-hidden="true">*</span>}
        </span>
      )}
    </motion.a>
  );
}

/** Wraps at the comma ("If git objects, / --force."), and never at a hyphen ("--force", "Work-life"; word joiners). */
const wrapped = (text: string) =>
  text.replace(/^[^,]*,/, (clause) => clause.replaceAll(' ', '\u00a0')).replaceAll('-', '-\u2060');

function PracticeRow({ practice, index, reduce }: { practice: Practice; index: number; reduce: boolean }) {
  const at = START + index * STEP;
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, x: -28 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: at, type: 'spring', stiffness: 300, damping: 26 }}
      className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 py-2 sm:grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:py-3"
    >
      <Mark crossedOut={!!practice.crossedOut} delay={at + MARK_AT} reduce={reduce} />
      <span className="min-w-0 text-balance font-extrabold leading-tight tracking-tight text-[clamp(1.15rem,min(4.8vw,3.4vh),1.75rem)]">
        {practice.crossedOut ? (
          <CrossedOut delay={at + MARK_AT} reduce={reduce}>
            {wrapped(practice.text)}
          </CrossedOut>
        ) : (
          wrapped(practice.text)
        )}
      </span>
      <span className="col-start-2 justify-self-start sm:col-start-auto sm:justify-self-end">
        <Stamp item={practice.item} delay={at + STAMP_AT} reduce={reduce} />
      </span>
    </motion.li>
  );
}

export function PracticesSlide({
  year,
  hero,
  practices,
  onShare,
  headingId,
}: {
  /** the wrapped year, as in the deck header */
  year: string;
  hero: ShameItem;
  practices: Practice[];
  onShare(): void;
  headingId: string;
}) {
  const reduce = !!useReducedMotion();
  const anySample = practices.some((p) => sampledOf(p.item));
  const after = START + practices.length * STEP + 0.15;
  const late = (extra = 0) =>
    reduce
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: after + extra, type: 'spring' as const, stiffness: 260, damping: 24 },
        };
  return (
    <div className="grid min-w-0 gap-y-6 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-center md:gap-x-12">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 40, rotate: -6 }}
        animate={{ opacity: 1, y: 0, rotate: -1.5 }}
        transition={{ delay: 0.25, type: 'spring', stiffness: 220, damping: 20 }}
        className="min-w-0 rounded-2xl shadow-[10px_10px_0_0_var(--shape)]"
      >
        <div style={PAPER} className="rounded-2xl bg-bg px-4 py-4 text-fg sm:px-8 sm:py-6">
          <SlideHeading
            id={headingId}
            className={`border-b-4 border-fg pb-2.5 font-black uppercase leading-none tracking-tight text-balance text-accent ${year.length > 7 ? TITLE_LONG : TITLE}`}
          >
            {COPY.practicesTitle(year)}
          </SlideHeading>
          <ul className="divide-y-2 divide-line">
            {practices.map((practice, i) => (
              <PracticeRow key={practice.item.id} practice={practice} index={i} reduce={reduce} />
            ))}
          </ul>
        </div>
      </motion.div>
      <div className="min-w-0">
        <motion.p {...late()} className="font-black leading-[0.95] tracking-tight text-[clamp(1.9rem,min(8vw,8vh),4.5rem)]">
          {COPY.practicesPunchline}
        </motion.p>
        {anySample && (
          <motion.div {...late(0.1)}>
            <Footnote text={COPY.sampleNote} marker className="mt-4" />
          </motion.div>
        )}
        <motion.div {...late(0.15)} className="live-only mt-5 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
          <button type="button" onClick={onShare} aria-label={`Share: ${hero.title}`} className={`${PRIMARY} ${COMPACT}`}>
            {COPY.brag} <span aria-hidden="true">→</span>
          </button>
          <a href={`#${chargeAnchorId(hero.id)}`} className={`${SECONDARY} ${COMPACT}`}>
            The paper trail
          </a>
        </motion.div>
      </div>
    </div>
  );
}
