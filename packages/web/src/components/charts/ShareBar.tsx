/**
 * Part-of-whole bar with the validated categorical slots. Sorted desc; past maxSegments the
 * remainder folds into "Other". Never cycles colors.
 */

import { motion } from 'motion/react';
import { formatPercent } from '../../lib/format';
import { CHART_OTHER, CHART_SLOTS } from '../../lib/styles';

export interface ShareBarSegment {
  key: string;
  label: string;
  value: number;
}

export interface ShareBarProps {
  segments: ShareBarSegment[];
  /** default 4 */
  maxSegments?: number;
  ariaLabel: string;
  format?: (share: number) => string;
}

interface ResolvedSegment {
  key: string;
  label: string;
  share: number;
  color: string;
}

export function ShareBar({ segments, maxSegments = 4, ariaLabel, format = (s) => formatPercent(s) }: ShareBarProps) {
  const positive = segments.filter((s) => Number.isFinite(s.value) && s.value > 0).sort((a, b) => b.value - a.value);
  const total = positive.reduce((sum, s) => sum + s.value, 0);
  if (total <= 0) return null;

  const slots = Math.min(maxSegments, CHART_SLOTS.length);
  const head = positive.slice(0, slots);
  const tail = positive.slice(slots);
  const resolved: ResolvedSegment[] = head.map((s, i) => ({
    key: s.key,
    label: s.label,
    share: s.value / total,
    color: CHART_SLOTS[i],
  }));
  if (tail.length > 0) {
    resolved.push({
      key: '__other',
      label: 'Other',
      share: tail.reduce((sum, s) => sum + s.value, 0) / total,
      color: CHART_OTHER,
    });
  }

  const description = `${ariaLabel}: ${resolved.map((s) => `${s.label} ${format(s.share)}`).join(', ')}`;

  return (
    <div className="space-y-3">
      <div role="img" aria-label={description} className="flex h-4 w-full gap-0.5 overflow-hidden rounded-full bg-slate-800/40">
        {resolved.map((s, i) => (
          <motion.div
            key={s.key}
            className={`h-full ${s.color}`}
            title={`${s.label}: ${format(s.share)}`}
            initial={{ width: 0 }}
            whileInView={{ width: `${s.share * 100}%` }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 + i * 0.08, duration: 0.8, ease: 'easeOut' }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-hidden="true">
        {resolved.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={`h-3 w-3 shrink-0 rounded-sm ${s.color}`} />
            <span className="text-slate-200">{s.label}</span>
            <span className="tabular-nums text-slate-400">{format(s.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
