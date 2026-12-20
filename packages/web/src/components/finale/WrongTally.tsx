/**
 * "Times you were wrong (documented)": big count, tally marks, breakdown, and a source split.
 */

import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import type { CombinedShame } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { formatNumber, formatPercent } from '../../lib/format';
import { CountUp } from '../motion/CountUp';
import { SourceBadge } from '../sources/SourceBadge';

export interface WrongTallyProps {
  tally: CombinedShame['wrongTally'];
  av: Availability;
}

const MAX_MARKS = 50;

/** One group of up to 5 marks: 4 verticals + a diagonal strike. */
function markPaths(count: number): string[] {
  const paths: string[] = [];
  for (let i = 0; i < Math.min(count, 4); i++) {
    const x = 4 + i * 6;
    paths.push(`M ${x} 3 L ${x} 23`);
  }
  if (count >= 5) paths.push('M 1 19 L 25 7');
  return paths;
}

function TallyMarks({ total }: { total: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const reduce = useReducedMotion();
  const marks = Math.min(total, MAX_MARKS);
  const groups = Math.ceil(marks / 5);
  const extra = total - marks;

  return (
    <div ref={ref} className="flex flex-wrap items-center gap-x-3 gap-y-2" aria-hidden="true">
      {Array.from({ length: groups }, (_, g) => {
        const inGroup = Math.min(5, marks - g * 5);
        return (
          <svg key={g} viewBox="0 0 26 26" className="h-7 w-7" fill="none">
            {markPaths(inGroup).map((d, i) => {
              const delay = (g * 5 + i) * 0.03;
              return (
                <motion.path
                  key={i}
                  d={d}
                  className="stroke-slate-300"
                  strokeWidth={2}
                  strokeLinecap="round"
                  initial={{ pathLength: reduce ? 1 : 0, opacity: reduce ? 1 : 0 }}
                  animate={inView || reduce ? { pathLength: 1, opacity: 1 } : undefined}
                  transition={reduce ? { duration: 0 } : { duration: 0.25, delay, ease: 'easeOut' }}
                />
              );
            })}
          </svg>
        );
      })}
      {extra > 0 && <span className="text-sm text-slate-400">+{formatNumber(extra)} more</span>}
    </div>
  );
}

export function WrongTally({ tally, av }: WrongTallyProps) {
  if (tally.total <= 0) return null;
  const splitTotal = tally.claude + tally.github;
  const split = [
    { source: 'claude' as const, count: tally.claude, bar: 'bg-claude' },
    { source: 'github' as const, count: tally.github, bar: 'bg-github' },
  ].filter((s) => s.count > 0);
  const showSplit = av.multi && splitTotal > 0 && split.length > 0;

  return (
    <div className="grid grid-cols-1 gap-8 rounded-2xl border border-slate-700/50 bg-slate-800/30 p-6 backdrop-blur-md md:grid-cols-2 md:p-8">
      <div>
        <CountUp value={tally.total} className="block text-7xl font-black tabular-nums text-slate-50" />
        <p className="mt-1 text-sm uppercase tracking-wider text-slate-400">times you were wrong (documented)</p>
        <div className="mt-5">
          <TallyMarks total={tally.total} />
        </div>
      </div>
      <div className="flex flex-col justify-center">
        {tally.breakdown.length > 0 && (
          <ul className="space-y-2">
            {tally.breakdown.map((b) => (
              <li key={b.label} className="flex items-baseline text-sm text-slate-300">
                <span>{b.label}</span>
                <span className="mx-2 flex-1 border-b border-dotted border-slate-700" aria-hidden="true" />
                <span className="font-semibold tabular-nums text-slate-50">{formatNumber(b.count)}</span>
              </li>
            ))}
          </ul>
        )}
        {showSplit && (
          <div className="mt-6">
            <div
              className="flex h-3 gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={split.map((s) => `${s.source === 'claude' ? 'Claude Code' : 'GitHub'} ${formatNumber(s.count)}`).join(', ')}
            >
              {split.map((s) => (
                <div
                  key={s.source}
                  className={`${s.bar} h-full`}
                  style={{ width: `${(s.count / splitTotal) * 100}%` }}
                  title={`${formatNumber(s.count)} (${formatPercent(s.count / splitTotal)})`}
                />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {split.map((s) => (
                <SourceBadge key={s.source} source={s.source} size="sm" detail={formatNumber(s.count)} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
