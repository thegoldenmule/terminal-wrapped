/**
 * Terminal Wrapped - Main App Component
 *
 * Story order: Intro (hero) → Shell → Claude → GitHub → Hall of Shame → Share card.
 * All gating goes through getAvailability(); chapters are numbered by what is present.
 */

import { MotionConfig } from 'motion/react';
import { useMemo } from 'react';
import type { Stats } from './api/types';
import { useStats } from './api/useStats';
import { getAvailability, type Availability } from './lib/availability';
import { formatNumber } from './lib/format';
import { highlightsFor } from './lib/highlights';
import { buildNavItems } from './lib/nav';
import { LayoutShell } from './components/layout/LayoutShell';
import { Section } from './components/layout/Section';
import { Chapter } from './components/layout/Chapter';
import type { ChapterHeaderProps } from './components/layout/ChapterHeader';
import { HeroSummary } from './components/summary/HeroSummary';
import { HighlightsSection } from './components/summary/HighlightsSection';
import { SecretsSection } from './components/summary/SecretsSection';
import { TopCommandsBarChart } from './components/charts/TopCommandsBarChart';
import { HourlyPatternBarChart } from './components/charts/HourlyPatternBarChart';
import { CategoryBarChart } from './components/charts/CategoryBarChart';
import { ActivityHeatmap } from './components/charts/ActivityHeatmap';
import { ParameterStatsChart } from './components/charts/ParameterStatsChart';
import { ClaudeChapter } from './components/claude/ClaudeChapter';
import { GitHubChapter } from './components/github/GitHubChapter';
import { HallOfShame } from './components/finale/HallOfShame';
import { ShareCard } from './components/finale/ShareCard';

function LoadingState() {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-center" role="status">
        <div className="motion-safe:animate-spin w-12 h-12 border-4 border-primary border-t-transparent rounded-full mx-auto" />
        <p className="text-slate-400 mt-4">Gathering the evidence…</p>
      </div>
    </div>
  );
}

function ErrorState({ error }: { error: string | null }) {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-center max-w-md px-4">
        <p className="text-4xl mb-4" aria-hidden="true">
          😕
        </p>
        <h1 className="text-2xl font-bold text-slate-200 mb-2">Couldn't load stats</h1>
        <p className="text-slate-400">{error || 'Stats data is not available. Make sure the CLI is running.'}</p>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <section className="min-h-[60vh] flex flex-col items-center justify-center text-center">
      <p className="text-6xl mb-6" aria-hidden="true">
        🫥
      </p>
      <h1 className="text-3xl md:text-4xl font-bold text-slate-100">Nothing to wrap.</h1>
      <p className="mt-4 max-w-md text-slate-400">
        Point us at a shell history file, Claude Code transcripts, or run{' '}
        <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200">gh auth login</code>.
      </p>
    </section>
  );
}

function ShellChapter({ stats, av }: { stats: Stats; av: Availability }) {
  const hasTimeData = stats.activityByDay.length > 0;
  const hasHourlyData = stats.activityByHour.some((h) => h.count > 0);
  const hasParameters =
    (stats.parameters?.topFlags.length ?? 0) > 0 || (stats.parameters?.commandFlagCombos.length ?? 0) > 0;
  const top = stats.topCommands[0];

  const header: ChapterHeaderProps | undefined = av.multi
    ? {
        source: 'shell',
        number: av.chapters.indexOf('shell') + 1,
        eyebrow: 'Shell',
        title: 'Where You Actually Work',
        subtitle: `${formatNumber(stats.meta.totalCommands)} commands across ${formatNumber(
          stats.meta.distinctCommands,
        )} tools.${top ? ` Mostly ${top.name}.` : ''}`,
        stat: { value: stats.meta.totalCommands, format: 'number', label: 'commands run' },
      }
    : undefined;

  return (
    <Chapter id="chapter-shell" source="shell" header={header}>
      {/* Top Commands */}
      <Section id="commands" title="Your Top Commands" subtitle="The commands you reach for most">
        <TopCommandsBarChart commands={stats.topCommands} maxItems={10} />
      </Section>

      {/* Favorite Flags */}
      {hasParameters && (
        <Section id="flags" title="Your Favorite Flags" subtitle="The options and arguments you use most">
          <ParameterStatsChart parameters={stats.parameters} />
        </Section>
      )}

      {/* Activity Section */}
      {hasTimeData && (
        <Section id="activity" title="Your Activity" subtitle="When you're most active in the terminal">
          <div className="space-y-12">
            <div>
              <h3 className="text-lg font-medium text-slate-300 mb-4">Daily Activity</h3>
              <ActivityHeatmap data={stats.activityByDay} weeks={26} endDate={stats.meta.dateRange.end} />
            </div>

            {hasHourlyData && (
              <div>
                <h3 className="text-lg font-medium text-slate-300 mb-4">Hourly Pattern</h3>
                <HourlyPatternBarChart data={stats.activityByHour} />
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Categories */}
      {stats.categories.length > 0 && (
        <Section id="categories" title="Command Categories" subtitle="How you spend your terminal time">
          <CategoryBarChart categories={stats.categories} maxItems={8} />
        </Section>
      )}

      {/* Secrets Detection */}
      {stats.secrets && (
        <Section
          id="secrets"
          title="Your Dirty Little Secrets"
          subtitle="Things you really shouldn't have typed into a terminal"
        >
          <SecretsSection secrets={stats.secrets} />
        </Section>
      )}

      {/* Highlights */}
      <Section id="highlights" title="Highlights" subtitle="Your terminal achievements">
        <HighlightsSection highlights={highlightsFor(stats, 'shell')} quirky={stats.quirky} />
      </Section>
    </Chapter>
  );
}

function Wrapped({ stats }: { stats: Stats }) {
  const av = useMemo(() => getAvailability(stats), [stats]);
  const navItems = useMemo(() => buildNavItems(av, stats), [av, stats]);

  return (
    <MotionConfig reducedMotion="user">
      <LayoutShell navItems={navItems} version={stats.meta.version}>
        {av.chapters.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            <HeroSummary stats={stats} av={av} />
            {av.shell && <ShellChapter stats={stats} av={av} />}
            {av.claude && stats.claude && (
              <ClaudeChapter claude={stats.claude} stats={stats} av={av} number={av.chapters.indexOf('claude') + 1} />
            )}
            {av.github && stats.github && (
              <GitHubChapter github={stats.github} stats={stats} av={av} number={av.chapters.indexOf('github') + 1} />
            )}
            {av.combined && <HallOfShame stats={stats} av={av} combined={av.combined} />}
            <ShareCard stats={stats} av={av} />
          </>
        )}
      </LayoutShell>
    </MotionConfig>
  );
}

function App() {
  const { stats, loading, error } = useStats();

  if (loading) return <LoadingState />;
  if (error || !stats) return <ErrorState error={error} />;
  return <Wrapped stats={stats} />;
}

export default App;
