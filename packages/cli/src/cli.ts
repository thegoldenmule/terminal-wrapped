/**
 * Main CLI implementation for Terminal Wrapped
 */

import { resolve } from 'path';
import { writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import open from 'open';

import { parseHistory, filterEventsByDate } from './history/parser';
import type { CommandEvent } from './history/models';
import { calculateStats } from './analytics';
import { mergeSourceStats } from './analytics/merge';
import type { ClaudeStats, GitHubStats } from './analytics/models';
import { loadClaudeStats } from './claude';
import { collectGitHubStats } from './github';
import { startServer } from './server/server';
import { copyWebBuildToDir } from './scaffolding/copyWebBuild';
import { createLogger, type Logger } from './util/logger';
import { detectDefaultHistoryPath, createTempDir, getSuggestedHistoryPaths } from './util/paths';
import { HistoryFileNotFoundError } from './util/errors';
import { resolveDateRange, parseDateInput, type DateFilters } from './util/dateRange';

export interface CLIOptions {
  /** Filter to a specific year (all sources) */
  year?: number;
  /** Include activity on or after this date (YYYY-MM-DD) */
  since?: string;
  /** Include activity on or before this date (YYYY-MM-DD) */
  until?: string;
  /** Maximum number of shell commands to parse */
  limit: string;
  /** Port to serve the UI on */
  port: string;
  /** Whether to open the browser automatically */
  open: boolean;
  /** Enable verbose logging */
  verbose: boolean;
  /** Path to write JSON stats instead of starting UI */
  json?: string;

  /** false under --no-shell */
  shell: boolean;
  /** false under --no-claude */
  claude: boolean;
  /** --claude-dir */
  claudeDir?: string;
  /** false under --no-gh */
  gh: boolean;
  /** --gh-user */
  ghUser?: string;
  /** --gh-max-calls (default "60") */
  ghMaxCalls: string;
  /** --gh-deep */
  ghDeep?: boolean;
  /** --gh-refresh */
  ghRefresh?: boolean;
  /** false under --no-gh-cache */
  ghCache: boolean;
  /** --gh-redact-private */
  ghRedactPrivate?: boolean;
  /** --gh-fixtures <dir> (hidden) */
  ghFixtures?: string;
  /** false under --no-quotes */
  quotes: boolean;
}

interface ShellResult {
  /** All parsed events (unfiltered by date) */
  events: CommandEvent[];
  /** Events within the requested date range */
  filtered: CommandEvent[];
  /** Why shell produced nothing (shown only if every source comes up empty) */
  problem?: { error?: unknown; message?: string };
}

/**
 * Main entry point for the CLI
 */
export async function runTerminalWrapped(
  historyPath: string | undefined,
  rawOptions: CLIOptions
): Promise<void> {
  const options = withDefaults(rawOptions);
  const logger = createLogger(options.verbose);

  try {
    const dateFilters = parseDateFilters(options, logger);
    const otherSourcesEnabled = options.claude || options.gh;

    // 1. Shell history (optional)
    const shell: ShellResult = options.shell
      ? await loadShell(historyPath, options, dateFilters, logger, otherSourcesEnabled)
      : { events: [], filtered: [] };

    // 2. Claude + GitHub, concurrently; a failure in one only warns
    const range = resolveDateRange(dateFilters);
    const [claude, github] = await Promise.all([
      options.claude
        ? safely<ClaudeStats>('Claude Code', logger, () =>
            loadClaudeStats({ claudeDir: options.claudeDir, range, quotes: options.quotes, logger }))
        : Promise.resolve(undefined),
      options.gh
        ? safely<GitHubStats>('GitHub', logger, () =>
            collectGitHubStats({
              login: options.ghUser,
              filters: dateFilters,
              maxCalls: parseInt(options.ghMaxCalls, 10) || 60,
              deep: !!options.ghDeep,
              refresh: !!options.ghRefresh,
              cache: options.ghCache,
              redactPrivate: !!options.ghRedactPrivate,
              fixturesDir: options.ghFixtures ? resolve(options.ghFixtures) : undefined,
              quotes: options.quotes,
              logger,
              shellEvents: shell.events,
            }))
        : Promise.resolve(undefined),
    ]);

    // 3. Nothing at all? Explain and fail.
    if (shell.filtered.length === 0 && !claude && !github) {
      reportNothingFound(shell, options, logger);
      process.exit(1);
      return;
    }

    if (shell.filtered.length === 0 && (claude || github)) {
      const names = [claude && 'Claude', github && 'GitHub'].filter(Boolean).join('/');
      logger.log(`No shell history found; showing ${names} stats only.`);
    }

    // 4. Calculate + merge
    logger.verbose('Calculating statistics...');
    const stats = mergeSourceStats(
      calculateStats(shell.filtered, { ...dateFilters, preFiltered: true }),
      { claude, github },
    );
    stats.meta.quotesIncluded = options.quotes;
    logger.verbose(`Generated stats with ${stats.topCommands.length} top commands`);

    // 5. Handle --json flag
    if (options.json) {
      const jsonPath = resolve(options.json);
      await writeFile(jsonPath, JSON.stringify(stats, null, 2));
      logger.log(`Stats written to: ${jsonPath}`);
      if (stats.github) {
        logger.log('Note: output contains private repository names/titles; use --gh-redact-private before sharing.');
      }
      return;
    }

    // 6. Set up and serve the web UI
    logger.log('Starting Terminal Wrapped UI...');

    // Create temp directory
    const tempDir = await createTempDir();
    logger.verbose(`Created temp directory: ${tempDir}`);

    // Copy web build
    await copyWebBuildToDir(tempDir);
    logger.verbose('Copied web build to temp directory');

    // Write stats.json
    const statsPath = resolve(tempDir, 'stats.json');
    await writeFile(statsPath, JSON.stringify(stats, null, 2));
    logger.verbose(`Wrote stats to: ${statsPath}`);

    // Start server
    const port = parseInt(options.port, 10) || 3000;
    const { url, close } = await startServer({ dir: tempDir, port });

    logger.log(`\n✨ Terminal Wrapped is ready!`);
    logger.log(`   ${url}\n`);

    // Open browser
    if (options.open) {
      logger.verbose('Opening browser...');
      await open(url);
    }

    // Keep process running
    logger.log('Press Ctrl+C to stop the server.');

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      logger.log('\nShutting down...');
      close();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      close();
      process.exit(0);
    });

    // Keep the process alive
    await new Promise(() => {});

  } catch (error) {
    handleError(error, logger);
    process.exit(1);
  }
}

/** Fill defaults for programmatic callers that omit the newer boolean flags. */
function withDefaults(o: CLIOptions): CLIOptions {
  return {
    ...o,
    limit: o.limit ?? '50000',
    port: o.port ?? '3000',
    open: o.open ?? true,
    verbose: !!o.verbose,
    shell: o.shell ?? true,
    claude: o.claude ?? true,
    gh: o.gh ?? true,
    ghMaxCalls: o.ghMaxCalls ?? '60',
    ghCache: o.ghCache ?? true,
    quotes: o.quotes ?? true,
  };
}

/** Run a source loader; any exception becomes a warning and `undefined`. */
async function safely<T>(name: string, logger: Logger, fn: () => Promise<T | undefined | null>): Promise<T | undefined> {
  try {
    return (await fn()) ?? undefined;
  } catch (error) {
    logger.warn(`${name} analysis failed: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof Error && error.stack) logger.verbose(error.stack);
    return undefined;
  }
}

/**
 * Parse shell history. An explicit missing path throws HistoryFileNotFoundError.
 * Auto-detect failures, missing/empty files and parse errors are recorded as a
 * `problem` (and only warned about when another source could still produce data).
 */
async function loadShell(
  historyPath: string | undefined,
  options: CLIOptions,
  dateFilters: DateFilters,
  logger: Logger,
  otherSourcesEnabled: boolean,
): Promise<ShellResult> {
  const empty = (problem: ShellResult['problem']): ShellResult => {
    const msg = problem?.message ?? (problem?.error instanceof Error ? problem.error.message : undefined);
    // Only worth mentioning now if another source may still produce data; the full
    // explanation is printed later if every source comes up empty.
    if (otherSourcesEnabled && msg) logger.verbose(`Shell history skipped: ${msg.split('\n')[0]}`);
    return { events: [], filtered: [], problem };
  };

  let resolvedPath: string;
  if (historyPath) {
    resolvedPath = resolve(historyPath);
    if (!existsSync(resolvedPath)) {
      throw new HistoryFileNotFoundError(resolvedPath);
    }
  } else {
    const detected = safeDetectHistoryPath();
    if (!detected) {
      return empty({ error: autoDetectError() });
    }
    logger.verbose(`Auto-detected history file: ${detected}`);
    if (!existsSync(detected)) {
      return empty({ error: new HistoryFileNotFoundError(detected) });
    }
    resolvedPath = detected;
  }

  logger.log(`Reading history from: ${resolvedPath}`);

  const limit = parseInt(options.limit, 10) || 50000;
  logger.verbose(`Parsing history with limit: ${limit}`);

  let events: CommandEvent[];
  try {
    events = await parseHistory(resolvedPath, { limit });
  } catch (error) {
    if (!otherSourcesEnabled) throw error;
    return empty({ error });
  }
  logger.verbose(`Parsed ${events.length} commands`);

  if (events.length === 0) {
    return empty({
      message: 'No commands found in history file. The history file may be empty or in an unrecognized format.',
    });
  }

  const filtered = filterEventsByDate(events, dateFilters);
  logger.verbose(`After date filtering: ${filtered.length} commands`);
  if (filtered.length === 0) {
    const r = empty({ message: 'No commands match the specified date filters.' });
    return { ...r, events };
  }

  return { events, filtered };
}

function safeDetectHistoryPath(): string | null {
  try {
    return detectDefaultHistoryPath();
  } catch {
    return null;
  }
}

function autoDetectError(): Error {
  const suggestions = safeSuggestions();
  return new Error(
    `Could not auto-detect history file.\n\n` +
    `Please specify the path explicitly:\n` +
    `  terminal-wrapped /path/to/your/history\n\n` +
    `Common history file locations:\n` +
    suggestions.map(s => `  ${s}`).join('\n')
  );
}

function safeSuggestions(): string[] {
  try {
    return getSuggestedHistoryPaths();
  } catch {
    return [];
  }
}

/** Every enabled source came up empty: print the most helpful explanation. */
function reportNothingFound(shell: ShellResult, options: CLIOptions, logger: Logger): void {
  const problem = shell.problem;
  if (options.shell && problem?.error) {
    handleError(problem.error, logger);
  } else if (options.shell && problem?.message) {
    logger.warn(problem.message);
  } else if (!options.shell) {
    logger.error('No data found: shell history is disabled (--no-shell).');
  } else {
    logger.warn('No commands found in history file.');
  }

  const disabled: string[] = [];
  if (!options.claude) disabled.push('--no-claude');
  if (!options.gh) disabled.push('--no-gh');
  const missing: string[] = [];
  if (options.claude) missing.push('no Claude Code transcripts were found (try --claude-dir)');
  if (options.gh) missing.push('GitHub was unavailable (is `gh` installed and authenticated?)');
  if (missing.length > 0) logger.log(`Also: ${missing.join('; ')}.`);
  if (disabled.length > 0) logger.log(`Disabled sources: ${disabled.join(', ')}.`);
}

/**
 * Parse date filter options. Bare YYYY-MM-DD dates are local; --until includes the whole day.
 */
function parseDateFilters(options: CLIOptions, logger: Logger): DateFilters {
  const result: DateFilters = {};

  if (options.year !== undefined && Number.isFinite(options.year)) {
    result.year = options.year;
  }

  if (options.since) {
    result.since = parseDateInput(options.since, false);
    if (!result.since) logger.warn(`Ignoring invalid --since date: ${options.since}`);
  }

  if (options.until) {
    result.until = parseDateInput(options.until, true);
    if (!result.until) logger.warn(`Ignoring invalid --until date: ${options.until}`);
  }

  return result;
}

/**
 * Handle errors with user-friendly messages
 */
function handleError(error: unknown, logger: Logger): void {
  if (error instanceof HistoryFileNotFoundError) {
    logger.error(error.message);
    logger.log('\nTip: Try specifying the path explicitly:');
    logger.log('  terminal-wrapped /path/to/your/history\n');
    logger.log('Common history file locations:');
    for (const suggestion of getSuggestedHistoryPaths()) {
      logger.log(`  ${suggestion}`);
    }
    return;
  }

  if (error instanceof Error) {
    logger.error(error.message);
    if (error.stack && process.env.DEBUG) {
      console.error(error.stack);
    }
    return;
  }

  logger.error(String(error));
}
