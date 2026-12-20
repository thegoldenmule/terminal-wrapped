/**
 * Main analytics orchestrator
 */

import type { CommandEvent } from '../history/models';
import type { Stats } from './models';
import { aggregateCommands } from './aggregates/commands';
import { aggregateCategories } from './aggregates/categories';
import { aggregateActivityByDay, aggregateActivityByHour, getDateRange } from './aggregates/timeseries';
import { aggregateDirectories } from './aggregates/directories';
import { aggregateParameters } from './aggregates/parameters';
import { aggregateSecrets } from './aggregates/secrets';
import { aggregateQuirky } from './aggregates/quirky';
import { generateHighlights } from './highlights';
import { resolveDateRange, isInRange, isUnbounded, formatLocalDate } from '../util/dateRange';

// Version from package.json (will be updated during build)
const VERSION = '0.1.0';

export interface CalculateStatsOptions {
  /** Filter to commands in a specific year */
  year?: number;
  /** Include commands on or after this date */
  since?: Date;
  /** Include commands on or before this date */
  until?: Date;
  /** Set when `events` were already filtered with the same options (skips re-filtering) */
  preFiltered?: boolean;
}

/**
 * Calculate all statistics from command events
 */
export function calculateStats(
  events: CommandEvent[],
  options: CalculateStatsOptions = {}
): Stats {
  // Apply date filters
  const filteredEvents = options.preFiltered ? events : filterByDate(events, options);

  // Run all aggregations
  const { topCommands, topFullCommands, totalCommands, distinctCommands } = aggregateCommands(filteredEvents);
  const categories = aggregateCategories(filteredEvents);
  const activityByDay = aggregateActivityByDay(filteredEvents);
  const activityByHour = aggregateActivityByHour(filteredEvents);
  const topDirectories = aggregateDirectories(filteredEvents);
  const parameters = aggregateParameters(filteredEvents);
  const secrets = aggregateSecrets(filteredEvents);
  const quirky = aggregateQuirky(filteredEvents);

  // Get date range
  const dateRange = getDateRange(filteredEvents);

  // Build partial stats for highlight generation
  const partialStats: Partial<Stats> = {
    meta: {
      generatedAt: new Date().toISOString(),
      version: VERSION,
      totalCommands,
      distinctCommands,
      dateRange: {
        start: dateRange.start?.toISOString().split('T')[0],
        end: dateRange.end?.toISOString().split('T')[0],
      },
      filters: {
        year: options.year,
        since: options.since ? formatLocalDate(options.since) : undefined,
        until: options.until ? formatLocalDate(options.until) : undefined,
      },
      sources: { shell: totalCommands > 0, claude: false, github: false },
    },
    topCommands,
    activityByHour,
    secrets,
    quirky,
  };

  // Generate highlights
  const highlights = generateHighlights(partialStats);

  // Assemble full stats
  const stats: Stats = {
    meta: partialStats.meta!,
    topCommands,
    topFullCommands,
    categories,
    activityByDay,
    activityByHour,
    topDirectories,
    parameters,
    secrets,
    quirky,
    highlights,
  };

  return stats;
}

/**
 * Filter events by date range (inclusive; events without timestamps are kept)
 */
function filterByDate(
  events: CommandEvent[],
  options: CalculateStatsOptions
): CommandEvent[] {
  const range = resolveDateRange(options);
  if (isUnbounded(range)) {
    return events;
  }
  return events.filter(event => isInRange(event.timestamp, range));
}

// Re-export types
export type { Stats, StatsMeta, TopCommand, TopFullCommand, Category, DayActivity, HourActivity, TopDirectory, ParameterStats, SecretsStats, SecretMatch, QuirkyStats, Highlight,
  SourceId, StatsSources, Receipt, ShameItem, WrongTally, CombinedShame,
  ClaudeStats, ClaudeEmbarrassing, ClaudeProject, ClaudeShameId,
  GitHubStats, GitHubShameId, GhShellSignals } from './models';
