/**
 * GitHub (gh) source — entry point.
 *
 * collectGitHubStats: detect gh -> fetch (GraphQL-first, REST fallback, budgeted) -> shell signals
 * -> buildGitHubStats (aggregate, detectors, score, highlights, privacy).
 */
import type { GitHubStats } from '../analytics/models';
import type { CommandEvent } from '../history/models';
import type { DateFilters } from '../util/dateRange';
import type { Logger } from '../util/logger';
import { aggregate } from './aggregate';
import { runDetectors } from './detectors/registry';
import { emptyDataset, fetchDataset } from './fetch';
import { buildGitHubHighlights } from './highlights';
import { buildRepoPrivacy, deepScrub, makeReceiptFactory } from './privacy';
import { resolveGitHubRange, ymd } from './range';
import { createFixtureRunner } from './runner/fixtureRunner';
import { GhUnavailableError } from './runner/errors';
import { createGhRunner, detectGh } from './runner/runner';
import { scoreGitHub } from './score';
import { buildShellSignals } from './shellSignals';
import type { DetectorContext, GhIdentity, GhRunner, GitHubDataset } from './types';

export { buildShellSignals } from './shellSignals';
export { resolveGitHubRange } from './range';
export type { GitHubDataset } from './types';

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
  /** override "now" (tests / reproducible fixture runs) */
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
  rangeClamped: boolean;
}

export interface BuildOptions {
  from: Date;
  to: Date;
  now: Date;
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
    from: opts.from,
    to: opts.to,
    now: opts.now,
    deep: opts.deep,
    quotes: opts.quotes,
    receipt,
    repoName: (r) => privacy.name(r),
    isPrivate: (r) => privacy.isPrivate(r),
  };

  const base = aggregate(ds, ctx);
  const det = runDetectors(ds, ctx, { logger: opts.logger });
  const items = det.items.map(({ facts: _facts, ...item }) => item);
  const shame = scoreGitHub(items, ds, ctx);
  const highlights = buildGitHubHighlights(det.items, { ...base, shame });

  const m = opts.meta ?? {};
  const stats: GitHubStats = {
    meta: {
      login: ds.login,
      ...(ds.name ? { name: ds.name } : {}),
      ...(ds.avatarUrl ? { avatarUrl: ds.avatarUrl } : {}),
      ...(ds.accountCreatedAt ? { accountCreatedAt: ds.accountCreatedAt } : {}),
      range: { from: opts.from.toISOString(), to: opts.to.toISOString() },
      rangeClamped: m.rangeClamped ?? false,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      source: m.source ?? 'graphql',
      apiCalls: m.apiCalls ?? 0,
      maxCalls: m.maxCalls ?? 0,
      cached: m.cached ?? false,
      partial: m.partial ?? false,
      skipped: [...(m.skipped ?? []), ...det.skipped.map((id) => `detector:${id}`)],
      warnings: m.warnings ?? [],
      redactedPrivate: opts.redactPrivate,
      sampled: {
        authoredPrs: ds.authoredPrs?.length ?? 0,
        reviewedPrs: ds.reviewedPrs?.length ?? 0,
        commits: ds.commits?.length ?? 0,
        comments: ds.comments?.length ?? 0,
      },
    },
    ...base,
    shame,
    shell: ds.shell,
    highlights,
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
      Object.values(o).forEach(visit);
    }
  };
  visit(stats);
  // shell commit messages are raw user text too
  if (stats.shell) stats.shell = { ...stats.shell, commitMessages: [] };
}

const fmtSecs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** Returns undefined when gh is missing/unauthenticated (logs one line). Never throws. */
export async function collectGitHubStats(opts: CollectGitHubOptions): Promise<GitHubStats | undefined> {
  const t0 = Date.now();
  const log = opts.logger;
  const now = opts.now ?? new Date();
  try {
    const range = resolveGitHubRange(opts.filters, now);
    const runner: GhRunner =
      opts.runner ??
      (opts.fixturesDir
        ? createFixtureRunner(opts.fixturesDir, { maxCalls: opts.maxCalls, logger: log })
        : createGhRunner({ maxCalls: opts.maxCalls, cache: opts.cache, refresh: opts.refresh, logger: log }));

    let identity: GhIdentity & { name?: string; avatarUrl?: string; createdAt?: string };
    try {
      identity = await detectGhWithProfile(runner);
    } catch (e) {
      if (e instanceof GhUnavailableError) {
        log.log(
          e.reason === 'not-installed'
            ? 'GitHub: skipped (gh not installed: https://cli.github.com)'
            : "GitHub: skipped (run 'gh auth login')",
        );
        return undefined;
      }
      log.log(`GitHub: skipped (${((e as Error)?.message ?? String(e)).split('\n')[0].slice(0, 160)})`);
      return undefined;
    }

    const login = opts.login || identity.login;
    log.log(
      `GitHub: signed in as @${identity.login} (gh ${identity.ghVersion})` +
        (login !== identity.login ? `, analyzing @${login}` : '') +
        ` - window ${ymd(range.from)} → ${ymd(range.to)}, budget ${opts.maxCalls} calls`,
    );

    const fetched = await fetchDataset(runner, {
      login,
      viewer: identity.login,
      range,
      deep: opts.deep,
      logger: log,
      viewerProfile: { name: identity.name, avatarUrl: identity.avatarUrl, createdAt: identity.createdAt },
    });
    log.log(`GitHub: ${fetched.progress}`);

    const ds = fetched.dataset;
    try {
      ds.shell = buildShellSignals(opts.shellEvents ?? [], range);
    } catch (e) {
      log.verbose(`GitHub: shell signals failed: ${(e as Error).message}`);
      ds.shell = null;
    }

    const stats = buildGitHubStats(ds, {
      from: range.from,
      to: range.to,
      now,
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
        rangeClamped: range.clamped,
      },
    });
    log.log(
      `GitHub: done in ${fmtSecs(Date.now() - t0)} - ${runner.callsMade} calls${runner.cacheHits ? ` (+${runner.cacheHits} cached)` : ''}, ` +
        `${fetched.skipped.length} skipped${fetched.partial ? ' (partial)' : ''}, ${stats.shame.items.length} embarrassing findings`,
    );
    return stats;
  } catch (e) {
    log.warn(`GitHub: failed unexpectedly (${(e as Error)?.message ?? e}); continuing without GitHub`);
    log.verbose((e as Error)?.stack ?? '');
    return undefined;
  }
}

/** detectGh, but also keeps name/avatar/created_at from `gh api user` for the REST fallback. */
async function detectGhWithProfile(runner: GhRunner) {
  let profile: { name?: string; avatar_url?: string; created_at?: string } = {};
  const wrapped: GhRunner = Object.create(runner, {
    rest: {
      value: async <T>(path: string, params?: Record<string, string | number>) => {
        const out = await runner.rest<T>(path, params);
        if (path === 'user') profile = (out ?? {}) as typeof profile;
        return out;
      },
    },
  });
  const id = await detectGh(wrapped);
  return { ...id, name: profile.name ?? undefined, avatarUrl: profile.avatar_url ?? undefined, createdAt: profile.created_at ?? undefined };
}

export { emptyDataset };
