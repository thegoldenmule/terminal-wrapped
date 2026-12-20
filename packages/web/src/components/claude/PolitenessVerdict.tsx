/**
 * Where you sit on the robot-uprising politeness scale.
 */

import { motion, useReducedMotion } from 'motion/react';
import type { ClaudeEmbarrassing } from '../../api/types';
import { formatNumber, formatPercent } from '../../lib/format';

export interface PolitenessVerdictProps {
  politeness: ClaudeEmbarrassing['politeness'];
}

const BANDS = ['First Against the Wall', 'Transactional', 'Courteous', 'Robot Whisperer'] as const;
/** band b covers [EDGES[b], EDGES[b+1]) of `rate` */
const EDGES = [0, 0.02, 0.08, 0.25, 0.5] as const;

const SUB_COPY: Record<string, string> = {
  'First Against the Wall When the Robots Rise': "The robots are keeping a list. You're on it.",
  Transactional: 'Claude is a vending machine to you. Noted.',
  Courteous: 'Polite enough to be spared. Probably.',
  'Robot Whisperer': 'You say please to a language model. Adorable. Safe.',
};

/** Piecewise-linear: equal-width bands, position within band by rate. Returns 0..1. */
function markerPosition(rate: number): { position: number; band: number } {
  const r = Math.min(Math.max(Number.isFinite(rate) ? rate : 0, 0), EDGES[4]);
  let band = 0;
  while (band < 3 && r >= EDGES[band + 1]) band++;
  const lo = EDGES[band];
  const hi = EDGES[band + 1];
  const frac = Math.min((r - lo) / (hi - lo), 1);
  return { position: (band + frac) / 4, band };
}

export function PolitenessVerdict({ politeness }: PolitenessVerdictProps) {
  const reduce = useReducedMotion();
  const { position, band } = markerPosition(politeness.rate);
  const left = `${(position * 100).toFixed(2)}%`;
  const sub = SUB_COPY[politeness.verdict];

  return (
    <div className="space-y-5">
      <div
        role="img"
        aria-label={`Politeness: ${formatPercent(politeness.rate, 1)} of prompts were polite. Verdict: ${politeness.verdict}`}
        className="pt-8"
      >
        <div className="relative">
          <motion.span
            aria-hidden="true"
            className="absolute -top-8 -translate-x-1/2 text-2xl"
            initial={{ left: reduce ? left : '0%' }}
            whileInView={{ left }}
            viewport={{ once: true }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 80, damping: 12, delay: 0.2 }}
          >
            🤖
          </motion.span>
          <div className="grid grid-cols-4 gap-1 overflow-hidden rounded-full">
            {BANDS.map((b, i) => (
              <div key={b} className={`h-3 ${i === band ? 'bg-claude' : 'bg-slate-700'}`} />
            ))}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1 text-[11px] leading-tight text-slate-400 md:text-xs" aria-hidden="true">
          {BANDS.map((b, i) => (
            <span key={b} className={`${i === 0 ? 'text-left' : i === 3 ? 'text-right' : 'text-center'} ${i === band ? 'font-semibold text-claude-300' : ''}`}>
              {b}
            </span>
          ))}
        </div>
      </div>

      <div>
        <p className="text-2xl font-black text-claude-300">{politeness.verdict}</p>
        {sub && <p className="mt-1 text-sm text-slate-300 md:text-base">{sub}</p>}
      </div>

      <p className="text-sm text-slate-400">
        please ×{formatNumber(politeness.please)} · thanks ×{formatNumber(politeness.thanks)} · sorry ×
        {formatNumber(politeness.sorryToClaude)} · {formatPercent(politeness.rate, 1)} polite
      </p>
    </div>
  );
}
