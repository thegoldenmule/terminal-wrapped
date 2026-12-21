/**
 * The Byline's split: one huge stacked bar, the AI's share of your commits (solid fg) against the
 * rest (yours, the panel showing through). Widths are the real `metric.value` and its complement
 * (lib/byline). The AI segment grows in from 0 when the slide appears; "you" is what's left.
 * Reduced motion → final widths at once. A segment too narrow for its label gets it underneath,
 * with a tick. Screen readers get one sentence (role="img").
 */

import { motion, useReducedMotion } from 'motion/react';
import { bylineAlt, bylineCaption, bylineSplit, type BylineSegment } from '../../lib/byline';

const BAR = 'flex h-[clamp(5.5rem,17vh,9.5rem)] w-full overflow-hidden rounded-2xl border-4 border-fg';
const NAME = 'block truncate text-sm font-black uppercase tracking-[0.12em] sm:text-lg';
const SHARE = 'block font-black leading-none tracking-tighter tabular-nums text-[clamp(1.75rem,min(7vw,8vh),3.5rem)]';

function Label({ name, seg, star, align }: { name: string; seg: BylineSegment; star: boolean; align: 'left' | 'right' }) {
  return (
    <span className={`flex min-w-0 flex-col justify-center whitespace-nowrap px-2 sm:px-5 ${align === 'left' ? 'items-start text-left' : 'items-end text-right'}`}>
      <span className={NAME}>{name}</span>
      <span className={SHARE}>
        {seg.text}
        {star && <span className="align-top text-[0.5em]">*</span>}
      </span>
    </span>
  );
}

export function BylineBar({ name, value, sampled }: { name: string; value: number; sampled: boolean }) {
  const reduce = useReducedMotion();
  const split = bylineSplit(value);
  const { ai, you } = split;
  const width = `${ai.share}%`;
  const aiLabel = ai.inside && <Label name={name} seg={ai} star={sampled} align="left" />;
  const outside = !ai.inside ? 'ai' : !you.inside ? 'you' : null;
  const tickAt = outside === 'ai' ? ai.share / 2 : 100 - you.share / 2;

  return (
    <figure className="mx-auto mt-5 w-full sm:mt-7">
      <div role="img" aria-label={bylineAlt(name, split)} className={BAR}>
        {reduce ? (
          <div aria-hidden="true" className="flex h-full shrink-0 bg-fg text-bg" style={{ width }}>
            {aiLabel}
          </div>
        ) : (
          <motion.div
            aria-hidden="true"
            className="flex h-full shrink-0 overflow-hidden bg-fg text-bg"
            initial={{ width: '0%' }}
            animate={{ width }}
            transition={{ duration: 1.1, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {aiLabel && (
              <motion.span
                className="flex"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35, delay: 1.25 }}
              >
                {aiLabel}
              </motion.span>
            )}
          </motion.div>
        )}
        <div aria-hidden="true" className="flex h-full min-w-0 flex-1 justify-end text-fg">
          {you.inside && <Label name="You" seg={you} star={false} align="right" />}
        </div>
      </div>
      {outside && (
        <div aria-hidden="true">
          <div className="relative h-3">
            <span className="absolute top-0 h-full w-1 -translate-x-1/2 rounded-b bg-fg" style={{ left: `${tickAt}%` }} />
          </div>
          <p className={`text-base font-black tabular-nums sm:text-xl ${outside === 'ai' ? 'text-left' : 'text-right'}`}>
            {outside === 'ai' ? name : 'You'} {outside === 'ai' ? ai.text : you.text}
            {outside === 'ai' && sampled && '*'}
          </p>
        </div>
      )}
      <figcaption className="mt-2 text-balance text-sm font-semibold text-muted sm:text-base">{bylineCaption(name)}</figcaption>
    </figure>
  );
}
