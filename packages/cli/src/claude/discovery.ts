/**
 * Locate Claude Code config roots and list transcript files.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { DateRange } from '../util/dateRange';

export interface ClaudeRoot {
  /** the `projects` directory */
  dir: string;
  source: 'flag' | 'env' | 'default';
}

export interface TranscriptFile {
  path: string;
  /** encoded project directory name, e.g. "-home-me-api" */
  projectDir: string;
  isSubagent: boolean;
  parentSessionId?: string;
  mtimeMs: number;
  size: number;
}

export interface RootResolution {
  roots: ClaudeRoot[];
  /** set when --claude-dir was given but is not a usable directory */
  invalidFlag?: string;
}

function isDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function expandHome(p: string): string {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

/** A root may be a config dir (contains projects/) or the projects dir itself. */
function toProjectsDir(p: string): string | null {
  const abs = path.resolve(expandHome(p));
  if (!isDir(abs)) return null;
  const nested = path.join(abs, 'projects');
  if (isDir(nested)) return nested;
  // Looks like a projects dir if it has subdirs containing .jsonl files, or is named projects.
  if (path.basename(abs) === 'projects') return abs;
  try {
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const inner = fs.readdirSync(path.join(abs, e.name));
      if (inner.some((f) => f.endsWith('.jsonl'))) return abs;
    }
  } catch {
    /* unreadable */
  }
  return null;
}

export function resolveClaudeRoots(
  opts: { claudeDir?: string },
  env: NodeJS.ProcessEnv = process.env,
): RootResolution {
  if (opts.claudeDir) {
    const dir = toProjectsDir(opts.claudeDir);
    if (!dir) return { roots: [], invalidFlag: opts.claudeDir };
    return { roots: [{ dir, source: 'flag' }] };
  }
  const candidates: { p: string; source: ClaudeRoot['source'] }[] = [];
  for (const p of (env.CLAUDE_CONFIG_DIR ?? '').split(',')) {
    if (p.trim()) candidates.push({ p: p.trim(), source: 'env' });
  }
  candidates.push({ p: path.join(os.homedir(), '.claude'), source: 'default' });
  candidates.push({ p: path.join(os.homedir(), '.config', 'claude'), source: 'default' });

  const seen = new Set<string>();
  const roots: ClaudeRoot[] = [];
  for (const c of candidates) {
    const dir = toProjectsDir(c.p);
    if (!dir) continue;
    let real = dir;
    try {
      real = fs.realpathSync(dir);
    } catch {
      /* keep */
    }
    if (seen.has(real)) continue;
    seen.add(real);
    roots.push({ dir, source: c.source });
  }
  return { roots };
}

export interface ListResult {
  files: TranscriptFile[];
  skippedByMtime: number;
  permissionErrors: number;
}

async function readdirSafe(dir: string, counter: { errors: number }): Promise<fs.Dirent[]> {
  try {
    return await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EACCES' || code === 'EPERM') counter.errors++;
    return [];
  }
}

/** projects/*\/*.jsonl plus projects/*\/*\/subagents/*.jsonl, sorted by path. */
export async function listTranscriptFiles(roots: ClaudeRoot[], range: DateRange): Promise<ListResult> {
  const counter = { errors: 0 };
  const found: Omit<TranscriptFile, 'mtimeMs' | 'size'>[] = [];

  for (const root of roots) {
    for (const proj of await readdirSafe(root.dir, counter)) {
      if (!proj.isDirectory()) continue;
      const projPath = path.join(root.dir, proj.name);
      for (const entry of await readdirSafe(projPath, counter)) {
        const entryPath = path.join(projPath, entry.name);
        if (entry.isFile() && entry.name.endsWith('.jsonl')) {
          found.push({ path: entryPath, projectDir: proj.name, isSubagent: false });
        } else if (entry.isDirectory()) {
          const subDir = path.join(entryPath, 'subagents');
          for (const sub of await readdirSafe(subDir, counter)) {
            if (sub.isFile() && sub.name.endsWith('.jsonl')) {
              found.push({
                path: path.join(subDir, sub.name),
                projectDir: proj.name,
                isSubagent: true,
                parentSessionId: entry.name,
              });
            }
          }
        }
      }
    }
  }

  const files: TranscriptFile[] = [];
  let skippedByMtime = 0;
  const sinceMs = range.since ? range.since.getTime() : undefined;
  for (const f of found) {
    let st: fs.Stats;
    try {
      st = await fs.promises.stat(f.path);
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === 'EACCES' || code === 'EPERM') counter.errors++;
      continue;
    }
    if (sinceMs !== undefined && st.mtimeMs < sinceMs) {
      skippedByMtime++;
      continue;
    }
    files.push({ ...f, mtimeMs: st.mtimeMs, size: st.size });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, skippedByMtime, permissionErrors: counter.errors };
}

/** "/home/me/.claude/projects" -> "~/.claude/projects" for log lines. */
export function shortenHome(p: string): string {
  const home = os.homedir();
  return home && (p === home || p.startsWith(home + path.sep)) ? '~' + p.slice(home.length) : p;
}
