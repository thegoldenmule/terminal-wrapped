/**
 * GitHub (gh) source — entry point.
 *
 * collectGitHubStats: detect gh -> fetch (GraphQL-first, REST fallback, budgeted) -> shell signals
 * -> buildGitHubStats (totals, charges, story, callbacks, privacy).
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type { GitHubStats } from '../analytics/models';
import type { CommandEvent } from '../history/models';
import type { DateFilters } from '../util/dateRange';
import type { Logger } from '../util/logger';
import { aggregate } from './aggregate';
import { runDetectors } from './detectors/registry';
import { fetchDataset } from './fetch';
import { buildRepoPrivacy, deepScrub, makeReceiptFactory } from './privacy';
import { resolveGitHubRange, type GhRange } from './range';
import { createFixtureRunner } from './runner/fixtureRunner';
import { GhUnavailableError } from './runner/errors';
import { createGhRunner, detectGh } from './runner/runner';
import { scoreGitHub } from './score';
import { buildShellSignals } from './shellSignals';
import { buildStory } from './story';
import { buildCallbacks } from './story/callbacks';
import type { DetectorContext, GhIdentity, GhRunner, GitHubDataset } from './types';

export interface CollectGitHubOptions {
  /** --gh-user (default: authenticated user) */
  login?: string;
  /** raw --year/--since/--until; github/range.ts applies the rolling-365d default */
  filters: DateFilters;
  /** --gh-max-calls, default 150 */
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
  /** override "now" (tests); otherwise <fixturesDir>/now.json, then the clock */
  now?: Date;
  /** inject a runner (tests) */
  runner?: GhRunner;
}

export interface BuildMeta {
  source: GitHubStats['meta']['source'];
  apiCalls: number;
  maxCalls: number;
  cached: boolean;
  partial: boolean;
  skipped: string[];
  warnings: string[];
}

export interface BuildOptions {
  range: GhRange;
  now: Date;
  /** false under --gh-user naming someone else */
  isViewer: boolean;
  deep: boolean;
  quotes: boolean;
  redactPrivate: boolean;
  meta?: Partial<BuildMeta>;
  logger?: Logger;
}

/** Pure: normalized dataset -> GitHubStats. Redaction and quote removal are applied centrally here. */
export function buildGitHubStats(ds: GitHubDataset, opts: BuildOptions): GitHubStats {
  const privacy = buildRepoPrivacy(ds, opts.redactPrivate);
  const receipt = makeReceiptFactory({ privacy, quotes: opts.quotes });
  const ctx: DetectorContext = {
    login: ds.login,
    from: opts.range.from,
    to: opts.range.to,
    period: opts.range.period,
    now: opts.now,
    deep: opts.deep,
    quotes: opts.quotes,
    receipt,
    repoName: (r) => privacy.name(r),
    isPrivate: (r) => privacy.isPrivate(r),
  };

  const { totals, calendar } = aggregate(ds, ctx);
  const det = runDetectors(ds, ctx, { logger: opts.logger });
  const shame = scoreGitHub(det.items, ds, ctx);
  const story = buildStory(ds, ctx, det.items, shame);
  shame.callbacks = buildCallbacks(ds, ctx, story, shame);

  const m = opts.meta ?? {};
  const stats: GitHubStats = {
    meta: {
      login: ds.login,
      isViewer: opts.isViewer,
      period: opts.range.period,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      source: m.source ?? 'graphql',
      apiCalls: m.apiCalls ?? 0,
      maxCalls: m.maxCalls ?? 0,
      cached: m.cached ?? false,
      partial: m.partial ?? false,
      skipped: [...(m.skipped ?? []), ...det.skipped.map((id) => `detector:${id}`)],
      warnings: m.warnings ?? [],
      redactedPrivate: opts.redactPrivate,
      coverage: ds.coverage,
    },
    totals,
    calendar,
    story,
    shame,
  };
  if (!opts.quotes) stripQuotes(stats);
  return deepScrub(stats);
}

function stripQuotes(stats: GitHubStats): void {
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if ('source' in o && 'label' in o && 'quote' in o) delete o.quote;
      if ('shareLine' in o) delete o.loop;
      Object.values(o).forEach(visit);
    }
  };
  visit(stats);
}

/** Fixture runs use a recorded clock, so they never go stale. */
function fixtureNow(dir: string | undefined): Date | undefined {
  const file = dir && join(dir, 'now.json');
  if (!file || !existsSync(file)) return undefined;
  const now = new Date(JSON.parse(readFileSync(file, 'utf8')).now);
  return Number.isNaN(now.getTime()) ? undefined : now;
}

const fmtSecs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Returns undefined when gh is missing/unauthenticated (logs one line). Never throws. */
export async function collectGitHubStats(opts: CollectGitHubOptions): Promise<GitHubStats | undefined> {
  const t0 = Date.now();
  const log = opts.logger;
  try {
    const now = opts.now ?? fixtureNow(opts.fixturesDir) ?? new Date();
    const range = resolveGitHubRange(opts.filters, now);
    const runner: GhRunner =
      opts.runner ??
      (opts.fixturesDir
        ? createFixtureRunner(opts.fixturesDir, { maxCalls: opts.maxCalls, logger: log })
        : createGhRunner({ maxCalls: opts.maxCalls, cache: opts.cache, refresh: opts.refresh, logger: log }));

    let identity: GhIdentity;
    try {
      identity = await detectGh(runner);
    } catch (e) {
      if (e instanceof GhUnavailableError) {
        log.log(
          e.reason === 'not-installed'
            ? 'GitHub: skipped (gh not installed: https://cli.github.com). Nothing to make fun of yet.'
            : "GitHub: skipped (run 'gh auth login'). Nothing to make fun of yet.",
        );
        return undefined;
      }
      log.log(`GitHub: skipped (${((e as Error)?.message ?? String(e)).split('\n')[0].slice(0, 160)})`);
      return undefined;
    }

    const isViewer = !opts.login || opts.login.toLowerCase() === identity.login.toLowerCase();
    const login = isViewer ? identity.login : opts.login!;
    log.log(
      `GitHub: signed in as @${identity.login} (gh ${identity.ghVersion})` +
        (isViewer ? '' : `, analyzing @${login}`) +
        ` - window ${range.period.from} → ${range.period.to}, budget ${opts.maxCalls} calls`,
    );

    const fetched = await fetchDataset(runner, {
      login,
      viewer: identity.login,
      range,
      deep: opts.deep,
      logger: log,
    });
    log.log(`GitHub: ${fetched.progress}`);

    const ds = fetched.dataset;
    try {
      // Shell history belongs to the person at the keyboard, not to --gh-user.
      ds.shell = isViewer ? buildShellSignals(opts.shellEvents ?? [], range) : null;
    } catch (e) {
      log.verbose(`GitHub: shell signals failed: ${(e as Error).message}`);
      ds.shell = null;
    }

    const stats = buildGitHubStats(ds, {
      range,
      now,
      isViewer,
      deep: opts.deep,
      quotes: opts.quotes,
      redactPrivate: opts.redactPrivate,
      logger: log,
      meta: {
        source: fetched.source,
        apiCalls: runner.callsMade,
        maxCalls: opts.maxCalls,
        cached: runner.cacheHits > 0,
        partial: fetched.partial,
        skipped: fetched.skipped,
        warnings: fetched.warnings,
      },
    });
    log.log(
      `GitHub: done in ${fmtSecs(Date.now() - t0)} - ${runner.callsMade} calls${runner.cacheHits ? ` (+${runner.cacheHits} cached)` : ''}, ` +
        `${fetched.skipped.length} skipped${fetched.partial ? ' (partial)' : ''}, ${stats.shame.items.length} things worth mentioning`,
    );
    return stats;
  } catch (e) {
    log.warn(`GitHub: failed unexpectedly (${(e as Error)?.message ?? e}); continuing without GitHub`);
    log.verbose((e as Error)?.stack ?? '');
    return undefined;
  }
}
