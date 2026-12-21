/**
 * The year as a contribution calendar, empty cells in --cell mixing towards --heat on busy days.
 * Days marked by story beats are outlined and labelled with numbered brackets under the grid,
 * with a text legend. The grid scrolls inside its own container and starts at the newest week.
 */

import { useLayoutEffect, useMemo, useRef } from 'react';
import type { DayCount, Period } from '../../api/types';
import { buildSpine, type SpineMark } from '../../lib/calendar';
import { formatNumber, pluralize } from '../../lib/format';
import { formatDateSpan, formatLongDate } from '../../lib/period';
import { MarkBadge } from './MarkBadge';

export interface CalendarSpineProps {
  calendar: DayCount[];
  marks: SpineMark[];
  period: Period;
  /** when set, these days are lit and every other day is dimmed (the Episodes slide) */
  lit?: ReadonlySet<string>;
  /** hide the Less/More legend and the mark list */
  bare?: boolean;
  /** a day's size in px */
  cell?: number;
}

const GAP = 3;
const LANE = 22;
const HEAT_MIX = [0, 30, 55, 80, 100] as const;
const heat = (level: number) =>
  level === 0 ? 'var(--cell)' : `color-mix(in srgb, var(--heat) ${HEAT_MIX[level]}%, var(--cell))`;
const DAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

export function CalendarSpine({ calendar, marks, period, lit, bare = false, cell: CELL = 14 }: CalendarSpineProps) {
  const COL = CELL + GAP;
  const model = useMemo(() => buildSpine(calendar, marks), [calendar, marks]);
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [model]);

  if (model.weeks.length === 0) return null;
  const width = model.weeks.length * COL - GAP;
  const singles = new Set(model.brackets.filter((b) => b.single).map((b) => b.n));
  // Long spans (a four-month fling) are shown by their bracket alone; outlining 120 cells is noise.
  const outlined = new Set(marks.filter((m) => spanDays(m.from, m.to) <= 31).map((m) => m.n));
  const label = `Contribution calendar, ${formatDateSpan(period.from, period.to)}: ${formatNumber(model.total)} ${pluralize(
    model.total,
    'contribution',
  )} on ${formatNumber(model.activeDays)} active ${pluralize(model.activeDays, 'day')}.`;

  return (
    <figure className="min-w-0">
      <div className="flex gap-2">
        <div
          className="flex shrink-0 flex-col pt-[22px] text-[10px] text-muted"
          style={{ gap: GAP }}
          aria-hidden="true"
        >
          {DAY_LABELS.map((d, i) => (
            <span key={i} style={{ height: CELL, lineHeight: `${CELL}px` }}>
              {d}
            </span>
          ))}
        </div>
        <div
          ref={scroller}
          data-no-swipe
          className="focus-ring min-w-0 overflow-x-auto rounded-md pb-2"
          tabIndex={0}
          role="group"
          aria-label="Contribution calendar, scrollable"
        >
          <div role="img" aria-label={label} style={{ width }}>
            <div className="relative mb-2 h-3 text-[11px] leading-3 text-muted" aria-hidden="true">
              {model.months.map((m) => (
                <span key={`${m.label}-${m.week}`} className="absolute top-0" style={{ left: m.week * COL }}>
                  {m.label}
                </span>
              ))}
            </div>
            <div className="flex" style={{ gap: GAP }}>
              {model.weeks.map((week, w) => (
                <div key={w} className="flex flex-col" style={{ gap: GAP }}>
                  {week.map((day, d) => {
                    if (!day) return <div key={d} style={{ width: CELL, height: CELL }} />;
                    const single = day.marks.some((n) => singles.has(n));
                    const marked = day.marks.some((n) => outlined.has(n));
                    const dim = lit && !lit.has(day.date);
                    return (
                      <div
                        key={d}
                        title={`${formatLongDate(day.date)}: ${formatNumber(day.count)} ${pluralize(day.count, 'contribution')}`}
                        className={`rounded-[3px] ${
                          single ? 'outline outline-2 outline-offset-1 outline-fg' : marked ? 'outline outline-1 -outline-offset-1 outline-fg' : ''
                        }`}
                        style={{
                          width: CELL,
                          height: CELL,
                          backgroundColor: !lit ? heat(day.level) : dim ? heat(day.count > 0 ? 1 : 0) : heat(4),
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
            {model.lanes > 0 && (
              <div className="relative mt-3" style={{ height: model.lanes * LANE }} aria-hidden="true">
                {model.brackets.map((b) => {
                  const left = b.startWeek * COL;
                  const w = (b.endWeek - b.startWeek + 1) * COL - GAP;
                  return (
                    <div key={b.n} className="absolute flex items-center gap-1.5" style={{ left, top: b.lane * LANE, height: LANE - 6 }}>
                      <span
                        className={`block h-2 border-fg ${b.single ? 'border-l' : 'border-x border-b'}`}
                        style={{ width: b.single ? CELL / 2 + 1 : w, marginLeft: b.single ? CELL / 2 : 0, alignSelf: 'flex-start' }}
                      />
                      <MarkBadge n={b.n} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      {!bare && (
      <figcaption className="mt-3 flex flex-col gap-3 text-sm text-muted sm:flex-row sm:items-start sm:justify-between">
        {model.brackets.length > 0 ? (
          <ol className="flex flex-wrap gap-x-5 gap-y-1.5">
            {[...model.brackets]
              .sort((a, b) => a.n - b.n)
              .map((b) => (
                <li key={b.n} className="inline-flex items-center gap-2">
                  <MarkBadge n={b.n} />
                  <span>{b.label}</span>
                </li>
              ))}
          </ol>
        ) : (
          <span />
        )}
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted" aria-hidden="true">
          Less
          {HEAT_MIX.map((_, level) => (
            <span key={level} className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: heat(level) }} />
          ))}
          More
        </span>
      </figcaption>
      )}
    </figure>
  );
}
