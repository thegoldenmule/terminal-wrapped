/**
 * Donut ring showing a single 0..1 share (e.g. AI co-authored commits).
 */

import { motion, useReducedMotion } from 'motion/react';
import type { SourceId } from '../../api/types';
import { CountUp } from '../motion/CountUp';

export interface PercentRingProps {
  /** 0..1 */
  value: number;
  label: string;
  sublabel?: string;
  source: SourceId;
  /** px, default 160 */
  size?: number;
}

const RING_STYLES: Record<SourceId, { stroke: string; text: string }> = {
  shell: { stroke: 'stroke-shell', text: 'text-shell-300' },
  claude: { stroke: 'stroke-claude', text: 'text-claude-300' },
  github: { stroke: 'stroke-github', text: 'text-github-300' },
};

export function PercentRing({ value, label, sublabel, source, size = 160 }: PercentRingProps) {
  const reduce = useReducedMotion();
  const share = Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), 1);
  const pct = Math.round(share * 100);
  const style = RING_STYLES[source];

  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" role="img" aria-label={`${pct}% ${label}`} className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="42" fill="none" strokeWidth="10" className="stroke-slate-800" />
          {share > 0 && (
            <motion.circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              className={style.stroke}
              initial={{ pathLength: reduce ? share : 0 }}
              whileInView={{ pathLength: share }}
              viewport={{ once: true, amount: 0.5 }}
              transition={reduce ? { duration: 0 } : { duration: 1.2, ease: 'easeOut' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden="true">
          <CountUp
            value={pct}
            format={(n) => `${Math.round(n)}%`}
            className={`text-3xl font-black tabular-nums ${style.text}`}
          />
          <span className="mt-0.5 max-w-[70%] text-[11px] leading-tight text-slate-400">{label}</span>
        </div>
      </div>
      {sublabel && <figcaption className="text-sm text-slate-400">{sublabel}</figcaption>}
    </figure>
  );
}
