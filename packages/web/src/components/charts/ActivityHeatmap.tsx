/**
 * Calendar heatmap for daily activity.
 * The grid ends at `endDate` (default: the latest date in the data, else today) so older
 * stats.json files still render.
 */

import { motion } from 'motion/react';
import { useMemo } from 'react';
import type { DayActivity, SourceId } from '../../api/types';
import { formatNumber, parseYmd } from '../../lib/format';
import { SOURCE_STYLES } from '../../lib/styles';

export interface ActivityHeatmapProps {
  data: DayActivity[];
  weeks?: number;
  /** default 'shell' */
  source?: SourceId;
  /** YYYY-MM-DD (or ISO); default: max date in data, else today */
  endDate?: string;
  /** default 'commands' */
  unit?: string;
  ariaLabel?: string;
}

const CELL = 10;
const GAP = 3;
const COL = CELL + GAP;

interface Cell {
  date: string;
  count: number;
}

export function ActivityHeatmap({ data, weeks = 26, source = 'shell', endDate, unit = 'commands', ariaLabel }: ActivityHeatmapProps) {
  const intensityClasses = SOURCE_STYLES[source].heat;

  const { grid, maxCount, monthLabels, total, activeDays } = useMemo(() => {
    const countMap = new Map<string, number>();
    let max = 0;
    let sum = 0;
    let latest = '';
    for (const day of data) {
      countMap.set(day.date, (countMap.get(day.date) ?? 0) + day.count);
      max = Math.max(max, countMap.get(day.date) ?? 0);
      sum += day.count;
      if (day.date > latest) latest = day.date;
    }

    const endStr = (endDate || latest).slice(0, 10);
    let end = endStr ? parseYmd(endStr) : new Date();
    if (Number.isNaN(end.getTime())) end = new Date();
    end = new Date(end.getFullYear(), end.getMonth(), end.getDate());

    const start = new Date(end);
    start.setDate(start.getDate() - weeks * 7);
    start.setDate(start.getDate() - start.getDay()); // align to Sunday

    const gridData: (Cell | null)[][] = [];
    const months: { label: string; weekIndex: number }[] = [];
    let currentMonth = -1;
    let active = 0;
    const current = new Date(start);
    let weekIndex = 0;

    while (current <= end) {
      const week: (Cell | null)[] = [];
      for (let d = 0; d < 7; d++) {
        if (current > end) {
          week.push(null);
        } else {
          const dateStr = toYmd(current);
          if (current.getMonth() !== currentMonth) {
            currentMonth = current.getMonth();
            months.push({ label: current.toLocaleString('en-US', { month: 'short' }), weekIndex });
          }
          const count = countMap.get(dateStr) ?? 0;
          if (count > 0) active++;
          week.push({ date: dateStr, count });
        }
        current.setDate(current.getDate() + 1);
      }
      gridData.push(week);
      weekIndex++;
    }

    // Drop month labels that would collide with the next one.
    const spaced = months.filter((m, i) => {
      const next = months[i + 1];
      return !next || next.weekIndex - m.weekIndex >= 3;
    });

    return { grid: gridData, maxCount: max, monthLabels: spaced, total: sum, activeDays: active };
  }, [data, weeks, endDate]);

  const getIntensityClass = (count: number): string => {
    if (count <= 0 || maxCount <= 0) return intensityClasses[0];
    const level = Math.min(Math.ceil((count / maxCount) * (intensityClasses.length - 1)), intensityClasses.length - 1);
    return intensityClasses[level];
  };

  const label =
    ariaLabel ??
    `Daily activity heatmap: ${formatNumber(total)} ${unit} over ${formatNumber(activeDays)} active days in the last ${grid.length} weeks`;

  return (
    <div className="space-y-2" role="img" aria-label={label}>
      <div className="flex gap-2">
        {/* Day labels */}
        <div className="flex flex-col gap-[3px] pt-[22px] text-[10px] leading-[10px] text-slate-400" aria-hidden="true">
          <span className="h-[10px]"></span>
          <span className="h-[10px]">Mon</span>
          <span className="h-[10px]"></span>
          <span className="h-[10px]">Wed</span>
          <span className="h-[10px]"></span>
          <span className="h-[10px]">Fri</span>
          <span className="h-[10px]"></span>
        </div>

        <div className="min-w-0 overflow-x-auto pb-2">
          {/* Month labels */}
          <div className="relative mb-2 h-3 text-xs leading-3 text-slate-400" style={{ width: grid.length * COL }} aria-hidden="true">
            {monthLabels.map((m) => (
              <span key={`${m.label}-${m.weekIndex}`} className="absolute top-0" style={{ left: m.weekIndex * COL }}>
                {m.label}
              </span>
            ))}
          </div>

          {/* Grid */}
          <div className="flex gap-[3px]">
            {grid.map((week, weekIdx) => (
              <div key={weekIdx} className="flex flex-col gap-[3px]">
                {week.map((day, dayIdx) => (
                  <motion.div
                    key={dayIdx}
                    className={`h-[10px] w-[10px] rounded-sm ${day ? getIntensityClass(day.count) : 'bg-transparent'}`}
                    initial={{ opacity: 0, scale: 0.5 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: (weekIdx * 7 + dayIdx) * 0.002, duration: 0.2 }}
                    title={day ? `${day.date}: ${formatNumber(day.count)} ${unit}` : undefined}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-2 text-xs text-slate-400" aria-hidden="true">
        <span>Less</span>
        {intensityClasses.map((cls, i) => (
          <div key={i} className={`h-[10px] w-[10px] rounded-sm ${cls}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

function toYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
