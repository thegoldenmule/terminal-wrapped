/**
 * “You're absolutely right!” ×N. Receipts come from the wrapping ShameCard.
 */

import type { ClaudeEmbarrassing } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { CountUp } from '../motion/CountUp';

export interface AbsolutelyRightProps {
  groveling: ClaudeEmbarrassing['groveling'];
}

export function AbsolutelyRight({ groveling }: AbsolutelyRightProps) {
  const side = [
    { label: 'apologies', value: groveling.apologies },
    { label: '“good catch”', value: groveling.goodCatch },
  ].filter((s) => s.value > 0);

  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="font-mono text-3xl font-black leading-tight text-slate-100 md:text-5xl">
          {'\u201C'}You&apos;re absolutely right!{'\u201D'}
        </p>
        {groveling.absolutelyRight > 0 && (
          <p className="mt-2 text-5xl font-black tabular-nums text-claude md:text-6xl">
            <span aria-hidden="true">×</span>
            <span className="sr-only">said </span>
            <CountUp value={groveling.absolutelyRight} duration={1.4} />
            <span className="sr-only"> times</span>
          </p>
        )}
      </div>
      {side.length > 0 && (
        <dl className="flex gap-8 md:flex-col md:gap-4 md:text-right">
          {side.map((s) => (
            <div key={s.label}>
              <dt className="text-xs uppercase tracking-wider text-slate-400">{s.label}</dt>
              <dd className="text-3xl font-black tabular-nums text-claude-300">{formatNumber(s.value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
