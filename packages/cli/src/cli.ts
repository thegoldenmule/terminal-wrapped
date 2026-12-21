/**
 * Main CLI implementation for GitHub Wrapped
 */

import { resolve } from 'path';
import { writeFile } from 'fs/promises';
import open from 'open';

import type { Stats } from './analytics/models';
import { loadTestimony } from './claude';
import { collectGitHubStats } from './github';
import { parseHistory } from './history/parser';
import type { CommandEvent } from './history/models';
import { copyWebBuildToDir } from './scaffolding/copyWebBuild';
import { startServer } from './server/server';
import { parseDateInput, resolveDateRange, type DateFilters } from './util/dateRange';
import { createLogger, type Logger } from './util/logger';
import { createTempDir, detectDefaultHistoryPath } from './util/paths';
import { VERSION } from './version';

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
  /** --gh-max-calls (default "150") */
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

/**
 * Main entry point for the CLI
 */
export async function runGitHubWrapped(historyPath: string | undefined, rawOptions: CLIOptions): Promise<void> {
  const options = withDefaults(rawOptions);
  const logger = createLogger(options.verbose);

  try {
    const filters = parseDateFilters(options, logger);

    // 1. Shell history only feeds GitHub jokes, so it is never required.
    const shellEvents = options.shell ? await loadShellEvents(historyPath, options, logger) : [];

    // 2. GitHub and testimony, concurrently; a failure in one only warns
    const [github, testimony] = await Promise.all([
      options.gh
        ? safely('GitHub', logger, () =>
            collectGitHubStats({
              login: options.ghUser,
              filters,
              maxCalls: parseInt(options.ghMaxCalls, 10) || 150,
              deep: !!options.ghDeep,
              refresh: !!options.ghRefresh,
              cache: options.ghCache,
              redactPrivate: !!options.ghRedactPrivate,
              fixturesDir: options.ghFixtures ? resolve(options.ghFixtures) : undefined,
              quotes: options.quotes,
              logger,
              shellEvents,
            }))
        : undefined,
      options.claude
        ? safely('Claude Code', logger, () =>
            loadTestimony({
              claudeDir: options.claudeDir,
              range: resolveDateRange(filters),
              quotes: options.quotes,
              logger,
            }))
        : undefined,
    ]);

    // 3. Assemble
    const stats = assembleStats({ github, testimony, shellUsed: shellEvents.length > 0, quotes: options.quotes });
    if (testimony && !stats.testimony) {
      logger.log(`Claude sightings skipped: these transcripts are yours, not @${github?.meta.login}'s. Nice try.`);
    }
    if (!stats.github && !stats.testimony) {
      logger.error("Nothing to make fun of yet. GitHub Wrapped needs GitHub: install gh and run 'gh auth login'.");
      process.exit(1);
      return;
    }

    // 4. Handle --json flag
    if (options.json) {
      const jsonPath = resolve(options.json);
      await writeFile(jsonPath, JSON.stringify(stats, null, 2));
      logger.log(`Handle with care. Results written to: ${jsonPath}`);
      if (stats.github && !stats.github.meta.redactedPrivate) {
        logger.log('Note: this file names your private repos and their titles. Use --gh-redact-private before showing anyone.');
      }
      return;
    }

    // 5. Set up and serve the web UI
    logger.log('Pulling up your year. Brace.');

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

    const label = stats.github?.meta.period.label;
    logger.log(`\n✨ GitHub Wrapped ${label ? `${label} ` : ''}is ready. You were warned.`);
    logger.log(`   ${url}\n`);

    // Open browser
    if (options.open) {
      logger.verbose('Opening browser...');
      await open(url);
    }

    // Keep process running
    logger.log("Press Ctrl+C when you've seen enough.");

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      logger.log('\nShutting down. It never happened.');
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
    logger.error(error instanceof Error ? error.message : String(error));
    if (error instanceof Error && error.stack && process.env.DEBUG) console.error(error.stack);
    process.exit(1);
  }
}

/** Testimony belongs to the person at the keyboard, so it is dropped when GitHub shows someone else. */
export function assembleStats(
  src: Pick<Stats, 'github' | 'testimony'> & { shellUsed: boolean; quotes: boolean },
): Stats {
  const { github } = src;
  const testimony = github && !github.meta.isViewer ? undefined : src.testimony;
  return {
    meta: {
      generatedAt: new Date().toISOString(),
      version: VERSION,
      // shell history only contributes through the viewer's own GitHub charges
      sources: { shell: src.shellUsed && !!github?.meta.isViewer, claude: !!testimony, github: !!github },
      quotesIncluded: src.quotes,
    },
    ...(github ? { github } : {}),
    ...(testimony ? { testimony } : {}),
  };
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
    ghMaxCalls: o.ghMaxCalls ?? '150',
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

/** All parsed shell events. Never throws; a failure is verbose-only unless the user named the file. */
async function loadShellEvents(
  historyPath: string | undefined,
  options: CLIOptions,
  logger: Logger,
): Promise<CommandEvent[]> {
  try {
    const path = historyPath ? resolve(historyPath) : detectDefaultHistoryPath();
    if (!path) {
      logger.verbose('Shell history skipped: could not detect a history file');
      return [];
    }
    const events = await parseHistory(path, { limit: parseInt(options.limit, 10) || 50000 });
    logger.verbose(`Parsed ${events.length} shell commands from ${path}`);
    return events;
  } catch (error) {
    const report = historyPath ? logger.warn : logger.verbose;
    report(`Shell history skipped: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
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
