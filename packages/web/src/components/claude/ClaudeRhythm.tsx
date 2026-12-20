/**
 * When You Summon Claude: prompt heatmap, hourly pattern, and session records.
 * Content only; ClaudeChapter wraps it in <Section id="claude-rhythm">.
 */

import type { ClaudeStats } from '../../api/types';
import { formatDateShort, formatDuration, formatNumber, weeksSpan } from '../../lib/format';
import { MetricCard } from '../cards/MetricCard';
import { ActivityHeatmap } from '../charts/ActivityHeatmap';
import { HourlyPatternBarChart } from '../charts/HourlyPatternBarChart';

export interface ClaudeRhythmProps {
  claude: ClaudeStats;
  referenceDate: string;
}

export function ClaudeRhythm({ claude, referenceDate }: ClaudeRhythmProps) {
  const { activityByDay, activityByHour, longestSession, busiestDay, lateNightSessions, meta } = claude;
  const hasDays = activityByDay.length > 0;
  const hasHours = activityByHour.some((h) => h.count > 0);

  let start = meta.dateRange.start;
  let end = meta.dateRange.end;
  if (hasDays && (!start || !end)) {
    const dates = activityByDay.map((d) => d.date).sort();
    start ??= dates[0];
    end ??= dates[dates.length - 1];
  }

  const tiles = [
    longestSession && (
      <MetricCard
        key="longest"
        label="Longest Session"
        value={formatDuration(longestSession.activeMinutes)}
        accentColor="claude"
        subtitle={`${longestSession.project} · ${formatNumber(longestSession.prompts)} prompts · ${formatNumber(longestSession.toolCalls)} tool calls`}
      />
    ),
    busiestDay && (
      <MetricCard
        key="busiest"
        label="Busiest Day"
        value={busiestDay.prompts}
        format={(n: number) => `${formatNumber(n)} prompts`}
        countUp
        accentColor="claude"
        subtitle={formatDateShort(busiestDay.date, referenceDate)}
      />
    ),
    lateNightSessions > 0 && (
      <MetricCard
        key="late"
        label="Late-Night Sessions"
        value={lateNightSessions}
        countUp
        accentColor="claude"
        subtitle="with a prompt between midnight and 5 AM"
      />
    ),
  ].filter(Boolean);

  return (
    <div className="space-y-12">
      {hasDays && (
        <div>
          <h3 className="mb-4 text-lg font-medium text-slate-300">Prompts per day</h3>
          <ActivityHeatmap
            data={activityByDay}
            source="claude"
            unit="prompts"
            endDate={end}
            weeks={weeksSpan(start, end)}
          />
        </div>
      )}
      {hasHours && (
        <div>
          <h3 className="mb-4 text-lg font-medium text-slate-300">Hourly pattern</h3>
          <HourlyPatternBarChart data={activityByHour} source="claude" unit="prompts" />
        </div>
      )}
      {tiles.length > 0 && <div className="grid grid-cols-1 gap-6 md:grid-cols-3">{tiles}</div>}
    </div>
  );
}
