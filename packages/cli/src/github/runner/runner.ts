/**
 * Real gh runner: spawns `gh api`, with timeouts, error classification,
 * a call budget, a concurrency semaphore and an optional disk cache.
 */
import { spawn as nodeSpawn, type SpawnOptions } from 'child_process';
import type { EventEmitter } from 'events';
import type { Readable, Writable } from 'stream';
import type { Logger } from '../../util/logger';
import type { CallBudgetLike, GhIdentity, GhRateLimitInfo, GhRunner, GqlAnswer } from '../types';
import { CallBudget } from './budget';
import { cacheKey, CACHE_VERSION, createDiskCache, type GhCache } from './cache';
import { GhBudgetExhausted, GhCallError, GhRateLimitError, GhUnavailableError } from './errors';
import { Semaphore } from './semaphore';

export interface ChildProcessLike extends EventEmitter {
  stdout: Readable | null;
  stderr: Readable | null;
  stdin: Writable | null;
  kill(signal?: NodeJS.Signals | number): boolean;
}

export type SpawnFn = (command: string, args: string[], options: SpawnOptions) => ChildProcessLike;

export interface RawGhResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  overflow: boolean;
  spawnError?: NodeJS.ErrnoException;
}

export interface GhRunnerOptions {
  maxCalls: number;
  logger?: Logger;
  /** default 30s */
  restTimeoutMs?: number;
  /** default 45s */
  graphqlTimeoutMs?: number;
  /** false disables the disk cache */
  cache?: boolean;
  /** --gh-refresh: skip cache reads */
  refresh?: boolean;
  cacheDir?: string;
  /** custom cache (tests) */
  cacheImpl?: GhCache;
  concurrency?: number;
  spawnFn?: SpawnFn;
  /** delay before a retry (default 1000ms) */
  retryDelayMs?: number;
  /**
   * REST search calls run one at a time, at least this far apart (default 2100ms: under the
   * 30-per-minute search limit, and no concurrent searches, which trip GitHub's secondary limit).
   */
  searchIntervalMs?: number;
  ghBinary?: string;
}

const MAX_STDOUT = 50 * 1024 * 1024;
const AUTH_RE = /gh auth login|HTTP 401|authentication required|token .* invalid|not logged (in)?to any|bad credentials/i;
const RATE_RE = /rate limit|HTTP 429|secondary rate|RATE_LIMITED/i;
const GQL_RETRY_RE = /timeout|timed out|something went wrong/i;
/** GraphQL errors that a later call would only repeat (SAML-protected orgs, deleted repos). */
const PERMANENT_ERRORS = new Set(['FORBIDDEN', 'NOT_FOUND', 'INSUFFICIENT_SCOPES']);

export function ghEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GH_PROMPT_DISABLED: '1',
    NO_COLOR: '1',
    GH_NO_UPDATE_NOTIFIER: '1',
    GH_PAGER: '',
    CLICOLOR: '0',
  };
}

/** Spawn gh, collect output, kill on timeout. Never rejects. */
export function execGh(
  spawnFn: SpawnFn,
  bin: string,
  args: string[],
  opts: { input?: string; timeoutMs: number },
): Promise<RawGhResult> {
  return new Promise((resolve) => {
    let child: ChildProcessLike;
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let outBytes = 0;
    let timedOut = false;
    let overflow = false;
    let settled = false;
    const finish = (r: Omit<RawGhResult, 'stdout' | 'stderr' | 'timedOut' | 'overflow'>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ...r,
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(err).toString('utf8'),
        timedOut,
        overflow,
      });
    };
    try {
      child = spawnFn(bin, args, { env: ghEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ code: null, stdout: '', stderr: '', timedOut: false, overflow: false, spawnError: e as NodeJS.ErrnoException });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      finish({ code: null });
    }, opts.timeoutMs);
    child.on('error', (e: NodeJS.ErrnoException) => finish({ code: null, spawnError: e }));
    child.stdout?.on('data', (d: Buffer) => {
      outBytes += d.length;
      if (outBytes > MAX_STDOUT) {
        overflow = true;
        try {
          child.kill('SIGKILL');
        } catch {
          /* ignore */
        }
        return;
      }
      out.push(Buffer.isBuffer(d) ? d : Buffer.from(String(d)));
    });
    child.stderr?.on('data', (d: Buffer) => err.push(Buffer.isBuffer(d) ? d : Buffer.from(String(d))));
    child.on('close', (code: number | null) => finish({ code }));
    if (child.stdin) {
      child.stdin.on('error', () => undefined);
      if (opts.input !== undefined) child.stdin.write(opts.input);
      child.stdin.end();
    }
  });
}

function tryParse(s: string): unknown {
  const t = s.trim();
  if (!t) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

function httpStatus(stderr: string, body: unknown): number | undefined {
  const m = /\(HTTP (\d{3})\)/.exec(stderr);
  if (m) return Number(m[1]);
  if (body && typeof body === 'object' && 'status' in body) {
    const n = Number((body as { status: unknown }).status);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

interface GqlBody {
  data?: unknown;
  errors?: { message?: string; type?: string }[];
  message?: string;
}

export interface GhResult {
  body: unknown;
  warnings: string[];
  /** false when GitHub cut the answer short (timeout, incomplete_results): usable, but never cached */
  complete: boolean;
}

/**
 * Classify a raw gh result. Returns parsed JSON (+ warnings for partial GraphQL data)
 * or throws a typed error.
 */
export function classifyGhResult(raw: RawGhResult, kind: 'graphql' | 'rest'): GhResult {
  if (raw.spawnError) {
    if (raw.spawnError.code === 'ENOENT') throw new GhUnavailableError('not-installed');
    throw new GhCallError('unknown', `failed to run gh: ${raw.spawnError.message}`);
  }
  if (raw.timedOut) throw new GhCallError('timeout', 'gh call timed out', undefined, true);
  if (raw.overflow) throw new GhCallError('parse', 'gh output exceeded 50MB');

  const body = tryParse(raw.stdout);
  const gql = (body && typeof body === 'object' ? body : {}) as GqlBody;
  const errMessages = Array.isArray(gql.errors) ? gql.errors.map((e) => e?.message || e?.type || 'error') : [];
  const errTypes = Array.isArray(gql.errors) ? gql.errors.map((e) => e?.type || '') : [];
  const status = httpStatus(raw.stderr, body);
  const message = [gql.message, ...errMessages, raw.stderr].filter(Boolean).join(' | ');

  // GraphQL partial success: data present alongside errors -> return with warnings.
  if (kind === 'graphql' && gql.data && typeof gql.data === 'object' && Object.keys(gql.data as object).length > 0) {
    if (errTypes.includes('RATE_LIMITED')) throw new GhRateLimitError(errMessages.join('; '));
    return { body, warnings: [...new Set(errMessages)], complete: errTypes.every((t) => PERMANENT_ERRORS.has(t)) };
  }

  if (raw.code === 0 && body !== undefined && !(kind === 'graphql' && errMessages.length)) {
    return { body, warnings: [], complete: (body as { incomplete_results?: unknown } | null)?.incomplete_results !== true };
  }

  // Failures.
  if (raw.code === 4 || status === 401 || AUTH_RE.test(raw.stderr)) {
    throw new GhUnavailableError('not-authenticated', raw.stderr.trim().split('\n')[0]);
  }
  if (status === 429 || errTypes.includes('RATE_LIMITED') || RATE_RE.test(message)) {
    throw new GhRateLimitError(message.slice(0, 200));
  }
  if (status === 502 || status === 503 || status === 504) {
    throw new GhCallError('http', `HTTP ${status}`, status, true);
  }
  if (kind === 'graphql' && errMessages.length) {
    throw new GhCallError('graphql', errMessages.join('; ').slice(0, 300), status, GQL_RETRY_RE.test(errMessages.join(' ')));
  }
  if (status === 403) throw new GhCallError('forbidden', (gql.message || raw.stderr.trim()).slice(0, 300), 403);
  if (status === 404) throw new GhCallError('not-found', (gql.message || 'Not Found').slice(0, 300), 404);
  if (body === undefined && raw.code === 0) throw new GhCallError('parse', 'gh returned non-JSON output');
  throw new GhCallError(
    status ? 'http' : 'unknown',
    (message || `gh exited with code ${raw.code}`).slice(0, 300),
    status,
    GQL_RETRY_RE.test(message),
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createGhRunner(opts: GhRunnerOptions): GhRunner {
  const spawnFn: SpawnFn = opts.spawnFn ?? (nodeSpawn as unknown as SpawnFn);
  const bin = opts.ghBinary ?? 'gh';
  const budget: CallBudgetLike = new CallBudget(opts.maxCalls);
  const sem = new Semaphore(opts.concurrency ?? 3);
  const cache: GhCache | null = opts.cacheImpl ?? (opts.cache ? createDiskCache({ dir: opts.cacheDir, refresh: opts.refresh }) : null);
  const host = process.env.GH_HOST || 'github.com';
  const retryDelay = opts.retryDelayMs ?? 1000;
  const searchInterval = opts.searchIntervalMs ?? 2100;
  let searchChain: Promise<void> = Promise.resolve();
  let lastSearchStart = -Infinity;

  /** Serialize REST searches and space their starts. */
  async function paced<T>(fn: () => Promise<T>): Promise<T> {
    const prev = searchChain;
    let release!: () => void;
    searchChain = new Promise<void>((r) => (release = r));
    await prev;
    try {
      const wait = lastSearchStart + searchInterval - Date.now();
      if (wait > 0) await sleep(wait);
      lastSearchStart = Date.now();
      return await fn();
    } finally {
      release();
    }
  }
  let login = '';
  let callsMade = 0;
  let cacheHits = 0;
  let lastRateLimit: GhRateLimitInfo | null = null;

  async function call(kind: 'graphql' | 'rest', args: string[], input: string | undefined, label: string) {
    if (!budget.tryTake()) throw new GhBudgetExhausted();
    callsMade++;
    let t0 = Date.now();
    const exec = () =>
      sem.run(() => {
        t0 = Date.now();
        return execGh(spawnFn, bin, args, {
          input,
          timeoutMs: kind === 'graphql' ? opts.graphqlTimeoutMs ?? 45_000 : opts.restTimeoutMs ?? 30_000,
        });
      });
    const raw = kind === 'rest' && /^search\//.test(label.replace(/^\//, '')) ? await paced(exec) : await exec();
    try {
      const res = classifyGhResult(raw, kind);
      const rl = (res.body as { data?: { rateLimit?: GhRateLimitInfo } })?.data?.rateLimit;
      if (rl && typeof rl === 'object') lastRateLimit = rl;
      opts.logger?.verbose(
        `gh ${kind} ${label}${rl ? ` (cost ${rl.cost ?? '?'}, remaining ${rl.remaining ?? '?'})` : ''} ${((Date.now() - t0) / 1000).toFixed(1)}s`,
      );
      return res;
    } catch (e) {
      opts.logger?.verbose(`gh ${kind} ${label} failed: ${(e as Error).message}`);
      throw e;
    }
  }

  const runner: GhRunner = {
    kind: 'gh',
    get callsMade() {
      return callsMade;
    },
    get cacheHits() {
      return cacheHits;
    },
    get lastRateLimit() {
      return lastRateLimit;
    },
    budget,
    setIdentity(l: string) {
      login = l;
    },

    async version(): Promise<string> {
      const raw = await execGh(spawnFn, bin, ['--version'], { timeoutMs: 10_000 });
      if (raw.spawnError) {
        if (raw.spawnError.code === 'ENOENT') throw new GhUnavailableError('not-installed');
        throw new GhUnavailableError('not-installed', raw.spawnError.message);
      }
      const m = /gh version (\S+)/.exec(raw.stdout);
      return m ? m[1] : raw.stdout.trim().split('\n')[0] || 'unknown';
    },

    async graphql<T>(op: string, query: string, variables: Record<string, unknown>) {
      const key = cache ? cacheKey([CACHE_VERSION, host, login, 'graphql', op, cacheKey([query]), variables]) : '';
      if (cache) {
        const hit = await cache.get<GqlAnswer<T>>(key);
        if (hit) {
          cacheHits++;
          return hit;
        }
      }
      let vars = variables;
      const attempt = async () => {
        const res = await call('graphql', ['api', 'graphql', '--input', '-'], JSON.stringify({ query, variables: vars }), op);
        return { data: (res.body as { data: T }).data, warnings: res.warnings, ...(res.complete ? {} : { cut: true }) };
      };
      /** Before asking again: half the page, or a pause when there is no page to halve. */
      const ease = async () => {
        if (typeof vars.first === 'number' && vars.first > 1) vars = { ...vars, first: Math.max(1, Math.floor(vars.first / 2)) };
        else await sleep(retryDelay);
      };
      let out: GqlAnswer<T>;
      try {
        out = await attempt();
        if (out.cut) {
          await ease();
          out = await attempt();
        }
      } catch (e) {
        if (!(e instanceof GhCallError) || !e.retryable) throw e;
        await ease();
        out = await attempt();
      }
      // A rerun must ask again for what this answer is missing.
      if (cache && !out.cut) await cache.set(key, out);
      return out;
    },

    async rest<T>(path: string, params: Record<string, string | number> = {}) {
      // Who is signed in is never cached: after `gh auth switch` it would name the previous account.
      const cached = cache && path !== 'user' ? cache : null;
      const key = cached ? cacheKey([CACHE_VERSION, host, login, 'rest', path, params]) : '';
      if (cached) {
        const hit = await cached.get<T>(key);
        if (hit !== undefined) {
          cacheHits++;
          return hit;
        }
      }
      const args = ['api', '-X', 'GET', path.replace(/^\//, '')];
      for (const [k, v] of Object.entries(params)) args.push('-f', `${k}=${v}`);
      let complete = true;
      const attempt = async () => {
        const res = await call('rest', args, undefined, path);
        complete = res.complete;
        return res.body as T;
      };
      let out: T;
      try {
        out = await attempt();
      } catch (e) {
        if (!(e instanceof GhCallError) || !e.retryable) throw e;
        await sleep(retryDelay);
        out = await attempt();
      }
      if (cached && complete) await cached.set(key, out);
      return out;
    },
  };
  return runner;
}

/**
 * gh --version (spawn only) then `gh api user` (one budgeted call).
 * Throws GhUnavailableError when gh is missing or not authenticated.
 */
export async function detectGh(runner: GhRunner): Promise<GhIdentity> {
  const ghVersion = await runner.version();
  let user: { login?: string };
  try {
    user = await runner.rest<{ login?: string }>('user');
  } catch (e) {
    if (e instanceof GhCallError && (e.status === 401 || e.kind === 'forbidden')) {
      throw new GhUnavailableError('not-authenticated', e.message);
    }
    throw e;
  }
  if (!user || !user.login) throw new GhUnavailableError('not-authenticated', 'gh api user returned no login');
  runner.setIdentity(user.login);
  return { login: user.login, ghVersion, host: process.env.GH_HOST || 'github.com' };
}
