/** Optional disk cache for gh responses: sha256 keys, 12h TTL, dir 0700, files 0600. */
import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import { homedir } from 'os';
import { join } from 'path';

export const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
/** Part of every key. Bumped when entries written by an older version must not be read. */
export const CACHE_VERSION = 2;

export interface GhCache {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

export function defaultCacheDir(): string {
  const base = process.env.XDG_CACHE_HOME || join(homedir(), '.cache');
  return join(base, 'terminal-wrapped', 'gh');
}

export function cacheKey(parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export interface DiskCacheOptions {
  dir?: string;
  ttlMs?: number;
  /** when true, never read (still writes) — --gh-refresh */
  refresh?: boolean;
  now?: () => number;
}

export function createDiskCache(opts: DiskCacheOptions = {}): GhCache {
  const dir = opts.dir ?? defaultCacheDir();
  const ttl = opts.ttlMs ?? CACHE_TTL_MS;
  const now = opts.now ?? Date.now;
  let ensured: Promise<void> | null = null;
  const ensureDir = () => {
    if (!ensured) {
      ensured = fs.mkdir(dir, { recursive: true, mode: 0o700 }).then(async () => {
        try {
          await fs.chmod(dir, 0o700);
        } catch {
          /* ignore */
        }
      });
    }
    return ensured;
  };

  return {
    async get<T>(key: string): Promise<T | undefined> {
      if (opts.refresh) return undefined;
      try {
        const file = join(dir, `${key}.json`);
        const stat = await fs.stat(file);
        if (now() - stat.mtimeMs > ttl) return undefined;
        const raw = await fs.readFile(file, 'utf8');
        return JSON.parse(raw) as T;
      } catch {
        return undefined;
      }
    },
    async set(key: string, value: unknown): Promise<void> {
      try {
        await ensureDir();
        const file = join(dir, `${key}.json`);
        const tmp = `${file}.${process.pid}.tmp`;
        await fs.writeFile(tmp, JSON.stringify(value), { mode: 0o600 });
        await fs.rename(tmp, file);
        await fs.chmod(file, 0o600).catch(() => undefined);
      } catch {
        /* cache is best-effort */
      }
    },
  };
}
