/**
 * Generic horizontal ranked bars (the TopCommandsBarChart look), tinted per source.
 */

import { motion } from 'motion/react';
import type { SourceId } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { SOURCE_STYLES } from '../../lib/styles';

export interface RankedBarListItem {
  label: string;
  count: number;
  sublabel?: string;
  icon?: string;
}

export interface RankedBarListProps {
  items: RankedBarListItem[];
  source: SourceId;
  /** default 10 */
  maxItems?: number;
  /** default true */
  mono?: boolean;
  unit?: string;
  ariaLabel: string;
}

export function RankedBarList({ items, source, maxItems = 10, mono = true, unit, ariaLabel }: RankedBarListProps) {
  const shown = items.slice(0, maxItems);
  if (shown.length === 0) return null;
  const max = Math.max(...shown.map((i) => i.count), 1);
  const bar = SOURCE_STYLES[source].barGradient;

  return (
    <ol className="space-y-3" aria-label={ariaLabel}>
      {shown.map((item, index) => (
        <motion.li
          key={`${item.label}-${index}`}
          className="relative"
          initial={{ opacity: 0, x: -20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: index * 0.05, duration: 0.4 }}
        >
          <div className="relative min-h-10 overflow-hidden rounded-lg bg-slate-800/30">
            <motion.div
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 rounded-lg bg-gradient-to-r ${bar}`}
              initial={{ width: 0 }}
              whileInView={{ width: `${(Math.max(item.count, 0) / max) * 100}%` }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.05 + 0.2, duration: 0.8, ease: 'easeOut' }}
            />
            <div className="relative z-10 flex min-h-10 items-center justify-between gap-3 px-4 py-1.5">
              <span className="flex min-w-0 items-center gap-2">
                {item.icon && (
                  <span aria-hidden="true" className="shrink-0">
                    {item.icon}
                  </span>
                )}
                <span className="flex min-w-0 flex-col">
                  <span className={`truncate text-sm font-medium text-slate-50 ${mono ? 'font-mono' : ''}`} title={item.label}>
                    {item.label}
                  </span>
                  {item.sublabel && <span className="truncate text-xs text-slate-300">{item.sublabel}</span>}
                </span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-slate-200">
                {formatNumber(item.count)}
                {unit && <span className="ml-1 text-xs text-slate-300">{unit}</span>}
              </span>
            </div>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
