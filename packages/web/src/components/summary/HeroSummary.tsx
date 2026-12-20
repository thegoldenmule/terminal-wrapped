/**
 * Hero section: title, source badges, one tile per source (or the single-source set),
 * and the shame teaser.
 */

import { motion } from 'motion/react';
import type { SourceId, Stats } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { formatCompact, formatDateRange, formatNumber } from '../../lib/format';
import { meterZone } from '../../lib/styles';
import { MetricCard, type MetricCardProps } from '../cards/MetricCard';
import { ConfettiBurst } from '../motion/ConfettiBurst';
import { SourceBadge } from '../sources/SourceBadge';

export interface HeroSummaryProps {
  stats: Stats;
  av: Availability;
}

const OFF_TITLES: Record<SourceId, string> = {
  shell: 'No shell history found (or --no-shell)',
  claude: 'No Claude Code transcripts found (or --no-claude)',
  github: 'GitHub skipped: gh missing, not logged in, or --no-gh',
};

const SOURCE_NAMES: Record<SourceId, string> = { shell: 'shell', claude: 'Claude Code', github: 'GitHub' };

const GRID_COLS: Record<number, string> = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3' };

type Tile = MetricCardProps & { key: string };

function buildTiles(stats: Stats, av: Availability): Tile[] {
  const top = stats.topCommands[0] ?? null;
  const claude = stats.claude;
  const github = stats.github;

  if (av.multi) {
    const tiles: Tile[] = [];
    if (av.shell) {
      tiles.push({
        key: 'shell',
        label: 'Shell Commands',
        value: stats.meta.totalCommands,
        subtitle: top ? `#1: ${top.name} ×${formatNumber(top.count)}` : undefined,
        accentColor: 'primary',
        countUp: true,
      });
    }
    if (av.claude && claude) {
      tiles.push({
        key: 'claude',
        label: 'Claude Tokens',
        value: claude.tokens.total,
        format: formatCompact,
        subtitle: `${formatNumber(claude.totals.sessions)} sessions · ${formatNumber(claude.totals.prompts)} prompts`,
        accentColor: 'claude',
        countUp: true,
      });
    }
    if (av.github && github) {
      tiles.push({
        key: 'github',
        label: 'GitHub Contributions',
        value: github.totals.contributions,
        subtitle: `@${github.meta.login} · ${formatNumber(github.totals.prsMerged)} PRs merged`,
        accentColor: 'github',
        countUp: true,
      });
    }
    return tiles;
  }

  const only = av.chapters[0];
  if (only === 'claude' && claude) {
    return [
      {
        key: 'tokens',
        label: 'Tokens',
        value: claude.tokens.total,
        format: formatCompact,
        subtitle: `≈ ${formatNumber(claude.tokens.warAndPeace)} War and Peaces`,
        accentColor: 'claude',
        countUp: true,
      },
      {
        key: 'prompts',
        label: 'Prompts',
        value: claude.totals.prompts,
        subtitle: `avg ${formatNumber(claude.prompts.avgWords)} words`,
        accentColor: 'secondary',
        countUp: true,
      },
      {
        key: 'hours',
        label: 'Active Hours',
        value: claude.totals.activeHours,
        subtitle: `${formatNumber(claude.totals.activeDays)} active days`,
        accentColor: 'accent',
        countUp: true,
      },
    ];
  }
  if (only === 'github' && github) {
    return [
      {
        key: 'contrib',
        label: 'Contributions',
        value: github.totals.contributions,
        subtitle: `@${github.meta.login}`,
        accentColor: 'github',
        countUp: true,
      },
      {
        key: 'merged',
        label: 'PRs Merged',
        value: github.totals.prsMerged,
        subtitle: `of ${formatNumber(github.totals.prsOpened)} opened`,
        accentColor: 'secondary',
        countUp: true,
      },
      {
        key: 'reviews',
        label: 'Reviews Given',
        value: github.totals.reviewsGiven,
        subtitle: `${formatNumber(github.totals.approvals)} approvals`,
        accentColor: 'accent',
        countUp: true,
      },
    ];
  }

  // Shell only: the legacy three tiles.
  const tiles: Tile[] = [
    {
      key: 'total',
      label: 'Total Commands',
      value: stats.meta.totalCommands,
      subtitle: 'commands executed',
      accentColor: 'primary',
      countUp: true,
    },
    {
      key: 'unique',
      label: 'Unique Commands',
      value: stats.meta.distinctCommands,
      subtitle: 'different commands',
      accentColor: 'secondary',
      countUp: true,
    },
  ];
  if (top) {
    tiles.push({
      key: 'top',
      label: '#1 Command',
      value: top.name,
      subtitle: `used ${formatNumber(top.count)} times`,
      accentColor: 'accent',
    });
  }
  return tiles;
}

function badgeDetail(stats: Stats, source: SourceId): string | undefined {
  if (source === 'shell') return `${formatNumber(stats.meta.totalCommands)} commands`;
  if (source === 'claude' && stats.claude) return `${formatCompact(stats.claude.tokens.total)} tokens`;
  if (source === 'github' && stats.github) return `${formatNumber(stats.github.totals.contributions)} contributions`;
  return undefined;
}

export function HeroSummary({ stats, av }: HeroSummaryProps) {
  const dateRangeText = formatDateRange(av.unionRange.start, av.unionRange.end);
  const shellOnly = !av.multi && av.chapters[0] === 'shell';
  const subtitleParts = [dateRangeText, ...(shellOnly ? [] : av.chapters.map((c) => SOURCE_NAMES[c]))].filter(Boolean);
  const tiles = buildTiles(stats, av);
  const combined = av.combined;
  const zone = combined ? meterZone(combined.score) : null;
  const allSources: SourceId[] = ['shell', 'claude', 'github'];

  return (
    <section id="hero" className="relative py-16 min-h-[60vh] flex flex-col justify-center scroll-mt-20">
      {/* Background confetti */}
      <ConfettiBurst count={40} />

      {/* Main heading */}
      <motion.div
        className="text-center mb-10"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      >
        <h1 className="text-5xl md:text-7xl font-bold pb-2 bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent">
          Your Terminal Wrapped
        </h1>
        {subtitleParts.length > 0 && <p className="text-xl text-slate-400 mt-4">{subtitleParts.join(' · ')}</p>}
      </motion.div>

      {/* Source badges */}
      {!shellOnly && (
        <ul className="flex flex-wrap justify-center gap-2 mb-10" aria-label="Data sources">
          {allSources.map((source, i) => {
            const on = av[source];
            return (
              <motion.li
                key={source}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.06, duration: 0.4 }}
              >
                <SourceBadge
                  source={source}
                  state={on ? 'on' : 'off'}
                  detail={on ? badgeDetail(stats, source) : undefined}
                  title={on ? undefined : OFF_TITLES[source]}
                />
              </motion.li>
            );
          })}
        </ul>
      )}

      {/* Metric cards */}
      <motion.div
        className={`grid grid-cols-1 ${GRID_COLS[Math.min(3, Math.max(1, tiles.length))]} gap-6`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6, duration: 0.6 }}
      >
        {tiles.map(({ key, ...tile }) => (
          <MetricCard key={key} {...tile} />
        ))}
      </motion.div>

      {/* Shame teaser */}
      {combined && zone && (
        <motion.p
          className="mt-10 text-center text-lg"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4, duration: 0.6 }}
        >
          <a
            href="#shame"
            className="inline-flex flex-wrap items-baseline justify-center gap-x-2 rounded-md px-3 py-1 text-slate-300 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shame-3"
          >
            <span>
              Shame score <strong className={`font-black tabular-nums ${zone.text}`}>{combined.score}</strong>
              {' · '}
              <span className={`font-semibold ${zone.text}`}>{combined.scoreLabel}</span>
            </span>
            <span className="text-sm text-slate-400 underline underline-offset-4">see the receipts ↓</span>
          </a>
        </motion.p>
      )}
    </section>
  );
}
