/**
 * Fixture runner: a GhRunner backed by in-memory maps or a directory of JSON files.
 * Used by tests and `--gh-fixtures <dir>`. Counts calls against the budget like the real runner.
 *
 * Directory layout:
 *   <dir>/<Op>.page<N>.json        GraphQL response bodies ({data, errors?}); N from the cursor
 *                                  (cursors in fixtures end with the next page number, e.g. "cursor:2")
 *   <dir>/rest/<slug>.<n>.json     REST bodies; slug = camelCased path ("search/commits" -> "searchCommits"),
 *   <dir>/rest/<slug>.json         n = 1-based call count for that slug (falls back to the un-numbered file)
 *   (<dir>/../rest/ is also searched)
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type { Logger } from '../../util/logger';
import type { CallBudgetLike, GhRateLimitInfo, GhRunner } from '../types';
import { CallBudget } from './budget';
import { GhBudgetExhausted, GhCallError, GhRateLimitError, GhUnavailableError } from './errors';
import { classifyGhResult } from './runner';

export type FixtureFailure = 'rate-limit' | 'timeout' | 'auth' | 'not-installed' | 'error' | 'forbidden';

type JsonBody = Record<string, unknown> | unknown[] | string | number | boolean | null;
type GqlFixture = JsonBody | ((vars: Record<string, unknown>) => unknown);
type RestFixture = JsonBody | ((params: Record<string, string | number>, n: number) => unknown);

export interface FixtureMap {
  /** op name -> response body, array of bodies by page, or function of variables */
  graphql?: Record<string, GqlFixture>;
  /** REST path (exact, or prefix ending in '*') -> body or function */
  rest?: Record<string, RestFixture>;
  /** op name or REST path -> injected failure */
  fail?: Record<string, FixtureFailure>;
  version?: string;
}

export interface FixtureRunnerOptions {
  maxCalls?: number;
  logger?: Logger;
}

export function restSlug(path: string): string {
  const parts = path.replace(/^\//, '').split(/[/_-]+/).filter(Boolean);
  return parts.map((p, i) => (i === 0 ? p : p[0].toUpperCase() + p.slice(1))).join('');
}

/** Page number from cursor-ish variables: trailing digits of `after`, else 1. */
export function pageFromVars(vars: Record<string, unknown>): number {
  for (const [k, v] of Object.entries(vars)) {
    if (!/after|cursor/i.test(k) || typeof v !== 'string') continue;
    const m = /(\d+)\s*$/.exec(v);
    if (m) return Number(m[1]);
  }
  return 1;
}

function failure(kind: FixtureFailure, what: string): Error {
  switch (kind) {
    case 'rate-limit':
      return new GhRateLimitError(`fixture rate limit (${what})`);
    case 'timeout':
      return new GhCallError('timeout', `fixture timeout (${what})`, undefined, true);
    case 'auth':
      return new GhUnavailableError('not-authenticated', 'fixture');
    case 'not-installed':
      return new GhUnavailableError('not-installed', 'fixture');
    case 'forbidden':
      return new GhCallError('forbidden', `fixture forbidden (${what})`, 403);
    default:
      return new GhCallError('unknown', `fixture error (${what})`);
  }
}

export function createFixtureRunner(source: string | FixtureMap, opts: FixtureRunnerOptions = {}): GhRunner {
  const map: FixtureMap = typeof source === 'string' ? {} : source;
  const dir = typeof source === 'string' ? source : undefined;
  const budget: CallBudgetLike = new CallBudget(opts.maxCalls ?? 60);
  const restCounts = new Map<string, number>();
  let callsMade = 0;
  let lastRateLimit: GhRateLimitInfo | null = null;

  const take = (what: string) => {
    const f = map.fail?.[what];
    if (f === 'auth' || f === 'not-installed') throw failure(f, what);
    if (!budget.tryTake()) throw new GhBudgetExhausted();
    callsMade++;
    if (f) throw failure(f, what);
  };

  const readJson = (file: string): unknown | undefined => {
    if (!existsSync(file)) return undefined;
    return JSON.parse(readFileSync(file, 'utf8'));
  };

  /** Run a fixture body through the real classifier so partial-error handling matches production. */
  const asResult = (body: unknown, kind: 'graphql' | 'rest') => {
    const hasErrors = !!(body && typeof body === 'object' && Array.isArray((body as { errors?: unknown }).errors));
    return classifyGhResult(
      { code: hasErrors ? 1 : 0, stdout: JSON.stringify(body), stderr: '', timedOut: false, overflow: false },
      kind,
    );
  };

  return {
    kind: 'fixtures',
    get callsMade() {
      return callsMade;
    },
    get cacheHits() {
      return 0;
    },
    get lastRateLimit() {
      return lastRateLimit;
    },
    budget,
    setIdentity() {
      /* no-op */
    },
    async version() {
      if (map.fail?.version === 'not-installed') throw new GhUnavailableError('not-installed');
      return map.version ?? 'fixtures';
    },

    async graphql<T>(op: string, _query: string, variables: Record<string, unknown>) {
      take(op);
      const page = pageFromVars(variables);
      let body: unknown;
      if (dir) {
        body = readJson(join(dir, `${op}.page${page}.json`));
      } else {
        const f = map.graphql?.[op];
        if (typeof f === 'function') body = (f as (v: Record<string, unknown>) => unknown)(variables);
        else if (Array.isArray(f)) body = f[page - 1];
        else body = f;
      }
      if (body === undefined) throw new GhCallError('not-found', `no fixture for GraphQL ${op} page ${page}`, 404);
      const res = asResult(body, 'graphql');
      const rl = (res.body as { data?: { rateLimit?: GhRateLimitInfo } })?.data?.rateLimit;
      if (rl) lastRateLimit = rl;
      opts.logger?.verbose(`fixture graphql ${op} page ${page}`);
      return { data: (res.body as { data: T }).data, warnings: res.warnings };
    },

    async rest<T>(path: string, params: Record<string, string | number> = {}) {
      const clean = path.replace(/^\//, '');
      take(clean);
      const slug = restSlug(clean);
      const n = (restCounts.get(slug) ?? 0) + 1;
      restCounts.set(slug, n);
      let body: unknown;
      if (dir) {
        for (const base of [join(dir, 'rest'), join(dir, '..', 'rest')]) {
          body = readJson(join(base, `${slug}.${n}.json`)) ?? readJson(join(base, `${slug}.json`));
          if (body !== undefined) break;
        }
      } else {
        const entries = Object.entries(map.rest ?? {});
        const hit =
          entries.find(([k]) => k === clean) ??
          entries.find(([k]) => k.endsWith('*') && clean.startsWith(k.slice(0, -1)));
        if (hit) {
          const f = hit[1];
          body = typeof f === 'function' ? (f as (p: Record<string, string | number>, n: number) => unknown)(params, n) : f;
        }
      }
      if (body === undefined) throw new GhCallError('not-found', `no fixture for REST ${clean}`, 404);
      opts.logger?.verbose(`fixture rest ${clean} #${n}`);
      return asResult(body, 'rest').body as T;
    },
  };
}
