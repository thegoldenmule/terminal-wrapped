/**
 * #gh-overview: identity (monogram, never the avatar), totals, calendar, streaks,
 * languages and top repos.
 */

import type { GitHubStats } from '../../api/types';
import { formatDateShort, formatNumber, formatPercent, pluralize } from '../../lib/format';
import { MetricCard } from '../cards/MetricCard';
import { Panel } from '../cards/Panel';
import { ActivityHeatmap } from '../charts/ActivityHeatmap';
import { RankedBarList } from '../charts/RankedBarList';
import { ShareBar } from '../charts/ShareBar';

export interface GitHubOverviewProps {
  github: GitHubStats;
  referenceDate: string;
}

export function GitHubOverview({ github, referenceDate }: GitHubOverviewProps) {
  const { meta, totals, activity, languages, topRepos } = github;
  const login = meta.login;
  const monogram = (login.charAt(0) || '?').toUpperCase();
  const hasCalendar = activity.byDay.length > 0;
  const { longestStreak } = activity;
  const streakRange =
    longestStreak.start && longestStreak.end
      ? `${formatDateShort(longestStreak.start, referenceDate)}–${formatDateShort(longestStreak.end, referenceDate)}`
      : undefined;

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <span
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-github/20 text-2xl font-black text-github-300"
          aria-hidden="true"
        >
          {monogram}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-slate-100">{meta.name ?? login}</p>
          <p className="truncate font-mono text-sm text-slate-400">@{login}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard
          label="Contributions"
          value={totals.contributions}
          subtitle={totals.restrictedContributions > 0 ? `${formatNumber(totals.restrictedContributions)} private` : undefined}
          accentColor="github"
          countUp
        />
        <MetricCard label="Commits" value={totals.commits} accentColor="github" countUp />
        <MetricCard
          label="PRs merged"
          value={totals.prsMerged}
          subtitle={`of ${formatNumber(totals.prsOpened)} opened`}
          accentColor="github"
          countUp
        />
        <MetricCard
          label="Reviews given"
          value={totals.reviewsGiven}
          subtitle={`${formatNumber(totals.approvals)} approvals`}
          accentColor="github"
          countUp
        />
      </div>

      {hasCalendar && (
        <>
          <Panel className="overflow-x-auto">
            <ActivityHeatmap
              data={activity.byDay}
              source="github"
              unit="contributions"
              weeks={53}
              endDate={meta.range.to.slice(0, 10)}
              ariaLabel={`GitHub contribution calendar: ${formatNumber(totals.contributions)} contributions`}
            />
          </Panel>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <MetricCard
              label="Longest streak"
              value={`${formatNumber(longestStreak.days)} ${pluralize(longestStreak.days, 'day')}`}
              subtitle={streakRange}
              accentColor="github"
            />
            <MetricCard
              label="Current streak"
              value={`${formatNumber(activity.currentStreak)} ${pluralize(activity.currentStreak, 'day')}`}
              accentColor="github"
            />
            <MetricCard
              label="Weekend share"
              value={formatPercent(activity.weekendShare)}
              subtitle="on weekends"
              accentColor="github"
            />
            {activity.busiestDay && (
              <MetricCard
                label="Busiest day"
                value={`${formatNumber(activity.busiestDay.count)}`}
                subtitle={`contributions on ${formatDateShort(activity.busiestDay.date, referenceDate)}`}
                accentColor="github"
              />
            )}
          </div>
        </>
      )}

      {(languages.length > 0 || topRepos.length > 0) && (
        <div className={`grid grid-cols-1 items-start gap-6 ${languages.length > 0 && topRepos.length > 0 ? 'lg:grid-cols-2' : ''}`}>
          {languages.length > 0 && (
            <Panel title="Languages" subtitle="By share of your code. Linguist colors politely ignored." source="github">
              <ShareBar
                segments={languages.map((l) => ({ key: l.name, label: l.name, value: l.share }))}
                ariaLabel={`Languages: ${languages
                  .slice(0, 4)
                  .map((l) => `${l.name} ${formatPercent(l.share)}`)
                  .join(', ')}`}
              />
            </Panel>
          )}
          {topRepos.length > 0 && (
            <Panel title="Top repos" subtitle="Commits, PRs and reviews combined." source="github">
              <RankedBarList
                items={topRepos
                  .map((r) => ({
                    label: r.name,
                    count: r.commits + r.prs + r.reviews,
                    sublabel: `${formatNumber(r.commits)} commits · ${formatNumber(r.prs)} PRs · ${formatNumber(r.reviews)} reviews`,
                    icon: r.isPrivate ? '🔒' : undefined,
                  }))
                  .sort((a, b) => b.count - a.count)}
                source="github"
                unit="contributions"
                ariaLabel="Top repositories by activity"
              />
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
