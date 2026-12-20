/**
 * GitHub (gh) source — entry point.
 * STUB: signature is the contract with cli.ts; body owned by the GitHub task.
 */
import type { GitHubStats } from '../analytics/models';
import type { CommandEvent } from '../history/models';
import type { DateFilters } from '../util/dateRange';
import type { Logger } from '../util/logger';

export interface CollectGitHubOptions {
  /** --gh-user (default: authenticated user) */
  login?: string;
  /** raw --year/--since/--until; github/range.ts applies the rolling-365d default */
  filters: DateFilters;
  /** --gh-max-calls, default 60 */
  maxCalls: number;
  deep: boolean;
  /** --gh-refresh */
  refresh: boolean;
  /** false under --no-gh-cache */
  cache: boolean;
  redactPrivate: boolean;
  /** --gh-fixtures <dir>: use fixture runner instead of spawning gh */
  fixturesDir?: string;
  /** false under --no-quotes */
  quotes: boolean;
  logger: Logger;
  /** shell history events (possibly empty) for offline gh/git shell signals */
  shellEvents: CommandEvent[];
}

/** Returns undefined when gh is missing/unauthenticated (logs one line). Never throws for that. */
export async function collectGitHubStats(opts: CollectGitHubOptions): Promise<GitHubStats | undefined> {
  void opts;
  return undefined;
}
