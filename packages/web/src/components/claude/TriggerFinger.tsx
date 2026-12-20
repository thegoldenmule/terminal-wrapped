/**
 * The Esc key, pressed a lot. Interruptions on the left, vetoes on the right.
 */

import { motion, useReducedMotion } from 'motion/react';
import type { ClaudeEmbarrassing } from '../../api/types';
import { formatDateShort, formatNumber } from '../../lib/format';
import { CommandPill } from '../cards/CommandPill';
import { RankedBarList } from '../charts/RankedBarList';
import { CountUp } from '../motion/CountUp';

export interface TriggerFingerProps {
  interruptions: ClaudeEmbarrassing['interruptions'];
  rejections: ClaudeEmbarrassing['rejections'];
  referenceDate: string;
}

const PRESS = {
  scale: [1, 0.92, 1, 0.92, 1, 0.92, 1],
  y: [0, 2, 0, 2, 0, 2, 0],
};

function Keycap() {
  const reduce = useReducedMotion();
  const cls =
    'inline-block select-none rounded-lg border border-slate-600 border-b-4 bg-slate-800 px-4 py-3 font-mono text-lg font-semibold text-slate-100 shadow-lg';
  if (reduce) {
    return (
      <span aria-hidden="true" className={cls}>
        esc
      </span>
    );
  }
  return (
    <motion.span
      aria-hidden="true"
      className={cls}
      initial={{ scale: 1, y: 0 }}
      whileInView={PRESS}
      viewport={{ once: true, amount: 0.8 }}
      transition={{ duration: 1.2, delay: 0.3, ease: 'easeInOut' }}
    >
      esc
    </motion.span>
  );
}

export function TriggerFinger({ interruptions, rejections, referenceDate }: TriggerFingerProps) {
  const hasInterruptions = interruptions.count > 0;
  const hasRejections = rejections.count > 0 && (rejections.byTool.length > 0 || rejections.topRejectedCommands.length > 0);
  const max = interruptions.maxInSession;
  const veto = rejections.topRejectedCommands[0];

  return (
    <div className={`grid gap-8 ${hasInterruptions && hasRejections ? 'md:grid-cols-2' : ''}`}>
      {hasInterruptions && (
        <div className="space-y-5">
          <div className="flex items-center gap-5">
            <Keycap />
            <div>
              <CountUp value={interruptions.count} className="block text-5xl font-black tabular-nums text-claude md:text-6xl" />
              <span className="text-sm uppercase tracking-wider text-slate-400">interruptions</span>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-700/50 bg-slate-800/30 p-4">
              <dt className="text-xs uppercase tracking-wider text-slate-400">Sessions affected</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-claude-300">{formatNumber(interruptions.sessionsAffected)}</dd>
            </div>
            <div className="rounded-lg border border-slate-700/50 bg-slate-800/30 p-4">
              <dt className="text-xs uppercase tracking-wider text-slate-400">Rage quits</dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-claude-300">{formatNumber(interruptions.rageQuits)}</dd>
            </div>
          </dl>
          {max && max.count > 0 && (
            <p className="text-sm text-slate-300">
              Record: <strong className="font-semibold text-slate-50">{formatNumber(max.count)}</strong> in one session (
              <span className="font-mono">{max.where}</span>
              {max.at && <>, {formatDateShort(max.at, referenceDate)}</>})
            </p>
          )}
        </div>
      )}
      {hasRejections && (
        <div className="space-y-4">
          <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Vetoed {formatNumber(rejections.count)} tool {rejections.count === 1 ? 'call' : 'calls'}
          </h4>
          <RankedBarList
            items={rejections.byTool.map((t) => ({ label: t.name, count: t.count }))}
            source="claude"
            maxItems={5}
            ariaLabel="Rejected tool calls by tool"
          />
          {veto && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
              Favorite veto: <CommandPill command={veto.name} count={veto.count} variant="highlight" />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
