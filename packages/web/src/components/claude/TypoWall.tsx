/**
 * Your typos, with the squiggle appearing after each chip lands.
 */

import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import type { ClaudeEmbarrassing } from '../../api/types';
import { formatNumber } from '../../lib/format';

export interface TypoWallProps {
  typos: ClaudeEmbarrassing['typos'];
}

function TypoChip({ typo, correction, count, index }: { typo: string; correction: string; count: number; index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const squiggle = inView || reduce ? 'decoration-shame-3' : 'decoration-transparent';
  return (
    <motion.li
      ref={ref}
      className="inline-flex items-baseline gap-2 rounded-lg border border-slate-700/60 bg-slate-800/40 px-3 py-2"
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.3, delay: index * 0.04 }}
    >
      <span
        className={`font-mono text-lg text-slate-100 underline decoration-wavy decoration-2 underline-offset-4 motion-safe:transition-colors motion-safe:delay-300 motion-safe:duration-500 ${squiggle}`}
      >
        {typo}
      </span>
      <span aria-hidden="true" className="text-slate-500">
        →
      </span>
      <span className="sr-only">should be</span>
      <span className="font-mono text-slate-400">{correction}</span>
      <span className="text-xs text-slate-400">×{formatNumber(count)}</span>
    </motion.li>
  );
}

export function TypoWall({ typos }: TypoWallProps) {
  const stats = [
    `${formatNumber(typos.total)} typos`,
    `${formatNumber(typos.unique)} unique`,
    `${formatNumber(typos.per1kWords)} per 1,000 words`,
    typos.doubledWords > 0 ? `${formatNumber(typos.doubledWords)} doubled words (the the)` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-400">{stats.join(' · ')}</p>
      {typos.top.length > 0 && (
        <ul className="flex flex-wrap gap-3" aria-label="Most frequent typos">
          {typos.top.map((t, i) => (
            <TypoChip key={`${t.typo}-${i}`} typo={t.typo} correction={t.correction} count={t.count} index={i} />
          ))}
        </ul>
      )}
    </div>
  );
}
