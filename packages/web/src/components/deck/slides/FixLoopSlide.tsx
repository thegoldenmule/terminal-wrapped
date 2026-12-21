/**
 * "Fix. Fix the fix. Repeat." The longest confirmed run of fixes that fixed each other, as a git log
 * that goes round: the real commit subjects arrive one by one, then a line runs from the last back to
 * the first and a dot keeps going round it for a while. Without a loop (--no-quotes, or another
 * offense leading the theme) it is the headline, the stat and the buttons.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LoopStep, ShameItem } from '../../../api/types';
import { COPY } from '../../../lib/copy';
import { FIXES_SHOWN, loopRows, returnPath } from '../../../lib/fixLoop';
import { Footnote } from '../../evidence/Footnote';
import { BleepedText } from '../../text/BleepedText';
import { Reveal, SlideHeading } from '../parts';
import { TITLE } from '../styles';
import { HeroStat, OffenseButtons } from './OffenseSlides';

/** The log starts once the slide has opened; then a row at a time. */
const LOG_START_S = 0.9;
const ROW_S = 0.38;
const RETURN_S = 0.7;
const LAP_S = 2.6;
const LAPS = 3;

/** Where the dots, the line back and the subjects sit, in px from the log's left edge. */
const DOT_X = 36;
const SIDE_X = 6;
const TEXT_X = 54;

const LARGE = '(min-width: 768px) and (min-height: 700px)';

function useLarge(): boolean {
  const [large, setLarge] = useState(() => window.matchMedia(LARGE).matches);
  useLayoutEffect(() => {
    const query = window.matchMedia(LARGE);
    const read = () => setLarge(query.matches);
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return large;
}

function LoopLog({ loop, count }: { loop: readonly LoopStep[]; count: number }) {
  const reduce = useReducedMotion();
  const large = useLarge();
  const rows = useMemo(() => loopRows(loop, count, large ? FIXES_SHOWN.large : FIXES_SHOWN.small), [loop, count, large]);
  const ref = useRef<HTMLOListElement>(null);
  const [ends, setEnds] = useState<{ top: number; bottom: number } | null>(null);

  // The line runs between the first and last dots, and rows are one or two lines tall.
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const read = () => {
      const dots = list.querySelectorAll<HTMLElement>('[data-loop-dot]');
      const from = list.getBoundingClientRect().top;
      const middle = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return Math.round(r.top + r.height / 2 - from);
      };
      const next = { top: middle(dots[0]), bottom: middle(dots[dots.length - 1]) };
      setEnds((e) => (e && e.top === next.top && e.bottom === next.bottom ? e : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(list);
    return () => observer.disconnect();
  }, [rows]);

  const returnAt = LOG_START_S + rows.length * ROW_S + 0.15;
  const back = ends && returnPath(DOT_X, SIDE_X, ends.top, ends.bottom, 11);

  return (
    <div data-fix-loop className="rounded-2xl bg-panel p-3 font-mono sm:p-5">
      <p aria-hidden="true" className="mb-2 text-xs text-muted sm:mb-3 sm:text-sm">
        $ git log --reverse --grep=fix
      </p>
      <ol ref={ref} className="relative">
        {rows.map((row, i) => (
          <motion.li
            key={row.kind === 'fix' ? row.id : 'more'}
            className="relative"
            style={{ paddingLeft: TEXT_X }}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28, delay: LOG_START_S + i * ROW_S }}
          >
            {row.kind === 'more' ? (
              <p className="py-1.5 text-[0.8125rem] font-bold text-muted sm:text-sm">{row.text}</p>
            ) : (
              <>
                {row.after && <p className="py-0.5 text-[0.6875rem] leading-tight text-muted sm:py-1 sm:text-xs">{row.after}</p>}
                <p className="relative">
                  <span
                    aria-hidden="true"
                    data-loop-dot
                    className="absolute top-[0.25rem] h-3 w-3 rounded-full bg-fg"
                    style={{ left: DOT_X - TEXT_X - 6 }}
                  />
                  <span className="line-clamp-2 break-words text-[0.8125rem] font-bold leading-snug sm:text-[0.9375rem]">
                    {row.scope && <span className="font-normal text-muted">{row.scope} </span>}
                    <BleepedText text={row.text} />
                  </span>
                </p>
              </>
            )}
          </motion.li>
        ))}
        {ends && back && (
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" stroke="currentColor" strokeWidth="2.5">
            <motion.path
              d={`M${DOT_X} ${ends.top} V${ends.bottom}`}
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={reduce ? { duration: 0 } : { duration: (rows.length - 1) * ROW_S, delay: LOG_START_S + 0.2, ease: 'linear' }}
            />
            <motion.path
              d={back}
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={reduce ? { duration: 0 } : { duration: RETURN_S, delay: returnAt, ease: 'easeInOut', opacity: { duration: 0.01, delay: returnAt } }}
            />
            <motion.path
              d={`M${DOT_X - 19} ${ends.top - 7} L${DOT_X - 9} ${ends.top} L${DOT_X - 19} ${ends.top + 7}`}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={reduce ? { duration: 0 } : { duration: 0.1, delay: returnAt + RETURN_S - 0.1 }}
            />
          </svg>
        )}
        {ends && back && !reduce && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 h-4 w-4 rounded-full border-[3px] border-fg bg-bg"
            style={{ offsetPath: `path("${back} L${DOT_X} ${ends.top} V${ends.bottom}")`, offsetRotate: '0deg' }}
            initial={{ offsetDistance: '0%', opacity: 0 }}
            animate={{ offsetDistance: '100%', opacity: [0, 1, 1, 0] }}
            transition={{
              offsetDistance: { duration: LAP_S, delay: returnAt + RETURN_S, repeat: LAPS - 1, ease: 'linear' },
              opacity: { duration: LAP_S * LAPS, times: [0, 0.02, 0.98, 1], delay: returnAt + RETURN_S },
            }}
          />
        )}
      </ol>
    </div>
  );
}

export function FixLoopSlide({ hero, onShare, headingId }: { hero: ShameItem; onShare(): void; headingId: string }) {
  const sampled = hero.basis === 'sample' && !!hero.footnote;
  const loop = hero.loop && hero.loop.length > 1 ? hero.loop : undefined;
  const words = (
    <div className="min-w-0 md:self-end">
      <Reveal>
        <SlideHeading id={headingId} className={TITLE}>
          {hero.shareLine}
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-2 sm:mt-5">
        <HeroStat stat={hero.stat} sampled={sampled} />
      </Reveal>
    </div>
  );
  const after = (
    <div className="min-w-0 md:self-start">
      {sampled && (
        <Reveal>
          <Footnote text={COPY.sampleNote} marker />
        </Reveal>
      )}
      <OffenseButtons item={hero} onShare={onShare} />
    </div>
  );
  if (!loop) {
    return (
      <div className="min-w-0">
        {words}
        {after}
      </div>
    );
  }
  return (
    <div className="grid min-w-0 gap-y-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-x-12 md:gap-y-0">
      {words}
      <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 md:self-center">
        <LoopLog loop={loop} count={hero.count} />
      </div>
      {after}
    </div>
  );
}
