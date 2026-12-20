/**
 * Extra viz inside the `temper` ShameCard: bleeped top swears, caps-lock count, worst day.
 */

import type { ClaudeEmbarrassing } from '../../api/types';
import { formatDateShort, formatNumber, pluralize } from '../../lib/format';
import { Bleep } from '../text/Bleep';

export interface TemperSwearsProps {
  temper: ClaudeEmbarrassing['temper'];
  /** for "Sep 17" vs "Sep 17, 2025" */
  referenceDate?: string;
}

export function TemperSwears({ temper, referenceDate }: TemperSwearsProps) {
  const { topSwears, capsLockPrompts, worstDay } = temper;
  if (topSwears.length === 0 && capsLockPrompts === 0 && !worstDay) return null;

  return (
    <div className="space-y-3">
      {topSwears.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-slate-400">Top words</span>
          <ul className="flex flex-wrap gap-2">
            {topSwears.map((s) => (
              <li
                key={s.word}
                className="inline-flex items-center gap-1.5 rounded-full border border-shame-3/40 bg-shame-3/10 px-3 py-1 text-sm"
              >
                <Bleep word={s.word} />
                <span className="text-xs tabular-nums text-shame-1">×{formatNumber(s.count)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(capsLockPrompts > 0 || worstDay) && (
        <p className="text-sm text-slate-300">
          {capsLockPrompts > 0 && (
            <>
              <strong className="font-semibold text-slate-50">{formatNumber(capsLockPrompts)}</strong>{' '}
              {pluralize(capsLockPrompts, 'prompt')} in ALL CAPS
            </>
          )}
          {capsLockPrompts > 0 && worstDay && ' · '}
          {worstDay && (
            <>
              Worst day: <strong className="font-semibold text-slate-50">{formatDateShort(worstDay.date, referenceDate)}</strong> (
              {formatNumber(worstDay.count)} {pluralize(worstDay.count, 'meltdown')})
            </>
          )}
        </p>
      )}
    </div>
  );
}
