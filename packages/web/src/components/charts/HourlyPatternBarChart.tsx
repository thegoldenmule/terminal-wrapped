/**
 * 24-hour activity pattern bar chart
 */

import { motion } from 'motion/react';
import type { HourActivity, SourceId } from '../../api/types';
import { formatHour, formatNumber } from '../../lib/format';
import { SOURCE_STYLES } from '../../lib/styles';

export interface HourlyPatternBarChartProps {
  data: HourActivity[];
  /** default 'shell' */
  source?: SourceId;
  /** default 'commands' */
  unit?: string;
}

export function HourlyPatternBarChart({ data, source = 'shell', unit = 'commands' }: HourlyPatternBarChartProps) {
  const styles = SOURCE_STYLES[source];
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const peakHour = data.length
    ? data.reduce((peak, curr) => (curr.count > peak.count ? curr : peak), data[0])
    : undefined;
  const hasPeak = peakHour !== undefined && peakHour.count > 0;
  const label = hasPeak
    ? `Activity by hour of day. Peak at ${formatHour(peakHour.hour)} with ${formatNumber(peakHour.count)} ${unit}.`
    : 'Activity by hour of day';

  return (
    <div className="space-y-4">
      <div className="flex h-40 items-end justify-between gap-1" role="img" aria-label={label}>
        {data.map((item, index) => {
          const height = (item.count / maxCount) * 100;
          const isPeak = hasPeak && item.hour === peakHour.hour;
          return (
            <motion.div
              key={item.hour}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.02 }}
              title={`${formatHour(item.hour)}: ${formatNumber(item.count)} ${unit}`}
            >
              <motion.div
                className={`w-full rounded-t-sm ${isPeak ? `bg-gradient-to-t ${styles.barGradient}` : 'bg-slate-600/50'}`}
                initial={{ height: 0 }}
                whileInView={{ height: `${Math.max(height, 2)}%` }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.02 + 0.2, duration: 0.5, ease: 'easeOut' }}
                style={{ minHeight: item.count > 0 ? '4px' : '0px' }}
              />
            </motion.div>
          );
        })}
      </div>

      <div className="flex justify-between text-xs text-slate-400" aria-hidden="true">
        <span>12am</span>
        <span>6am</span>
        <span>12pm</span>
        <span>6pm</span>
        <span>11pm</span>
      </div>

      {hasPeak && (
        <p className="text-center text-sm text-slate-400">
          Peak activity at <span className={`font-medium ${styles.text}`}>{formatHour(peakHour.hour)}</span> with{' '}
          {formatNumber(peakHour.count)} {unit}
        </p>
      )}
    </div>
  );
}
