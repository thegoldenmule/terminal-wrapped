/**
 * Review speed gauge: your fastest approval in lines/min vs the ≈6 lines/min guidance.
 * Feature child of the `rubber-stamp` ShameCard. Requires item.metric.
 */

import type { ShameItem } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { Gauge } from '../charts/Gauge';
import { CountUp } from '../motion/CountUp';
import { ShameStamp } from '../motion/ShameStamp';
import { RichText } from '../text/RichText';

export interface RubberStampGaugeProps {
  item: ShameItem;
}

const RECOMMENDED = 6;

/** Smallest 1/2/5 × 10^k that is ≥ x. */
function niceCeil(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 1;
  const k = Math.floor(Math.log10(x));
  const base = 10 ** k;
  for (const m of [1, 2, 5, 10]) {
    if (m * base >= x) return m * base;
  }
  return 10 * base;
}

export function RubberStampGauge({ item }: RubberStampGaugeProps) {
  if (!item.metric) return null;
  const value = item.metric.value;
  const max = niceCeil(Math.max(value * 1.2, 10));
  const valueText = formatNumber(value);

  return (
    <div className="my-4">
      <div className="relative mx-auto max-w-md">
        <Gauge
          value={value}
          max={max}
          zones={[
            { to: RECOMMENDED, strokeClass: 'stroke-meter-clean', label: 'careful' },
            { to: 60, strokeClass: 'stroke-meter-chaotic', label: 'skimming' },
            { to: max, strokeClass: 'stroke-meter-disaster', label: "didn't read" },
          ]}
          ticks={[{ value: RECOMMENDED, label: 'recommended ≈6/min' }]}
          ariaLabel={`Fastest review: ${valueText} lines per minute, against a recommended ${RECOMMENDED} lines per minute`}
        >
          <CountUp value={value} className="block text-4xl font-black leading-none tabular-nums text-shame-3 md:text-5xl" />
          <span className="mt-1 text-xs uppercase tracking-wider text-slate-400">lines/min</span>
        </Gauge>
        <ShameStamp text="Approved" className="absolute bottom-10 right-0 md:-right-4" />
      </div>
      <RichText
        as="p"
        className="mt-4 text-center text-sm text-slate-300"
        text={`Review guidance is roughly 400 lines an hour (≈6 a minute). Your record: **${valueText} lines/min**.`}
      />
    </div>
  );
}
