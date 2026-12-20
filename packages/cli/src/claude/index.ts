/**
 * Claude Code transcript source — entry point.
 * roots -> files -> stream+normalize -> sessions -> context -> detectors -> shame/highlights
 */
import type { ClaudeEmbarrassing, ClaudeStats } from '../analytics/models';
import type { DateRange } from '../util/dateRange';
import type { Logger } from '../util/logger';
import { computeBaseline } from './aggregates/baseline';
import {
  detectAbandonedProjects,
  detectContextBankruptcy,
  detectGroveling,
  detectInterruptions,
  detectRageRetries,
  detectRejections,
  detectVague,
  detectYesMan,
} from './aggregates/behavioral';
import { detectLateNight, detectPoliteness, detectSelfCorrections, detectTemper } from './aggregates/emotional';
import { detectTypos } from './aggregates/typos';
import { buildContext, type ClaudeAnalysisContext } from './context';
import { listTranscriptFiles, resolveClaudeRoots, shortenHome, type TranscriptFile } from './discovery';
import type { ClaudeMessage, ToolUseRef } from './models';
import { normalizeEntry } from './normalize';
import { promisePool, readJsonlLines, type ReadStats } from './reader';
import { buildSessions } from './sessions';
import { generateClaudeHighlights } from './highlights';
import { buildShame } from './shame';
import { bump } from './text';

export interface LoadClaudeOptions {
  /** --claude-dir: a Claude config dir (contains projects/) or the projects dir itself */
  claudeDir?: string;
  range: DateRange;
  /** false under --no-quotes: omit every Receipt.quote */
  quotes: boolean;
  logger: Logger;
}

export { generateClaudeHighlights } from './highlights';

interface FileResult {
  messages: ClaudeMessage[];
  toolUses: [string, ToolUseRef][];
  versions: Map<string, number>;
  error?: string;
}

async function readFile(file: TranscriptFile, stats: ReadStats): Promise<FileResult> {
  const messages: ClaudeMessage[] = [];
  const toolUses: [string, ToolUseRef][] = [];
  const versions = new Map<string, number>();
  const ctx = { path: file.path, projectDir: file.projectDir, isSubagent: file.isSubagent, parentSessionId: file.parentSessionId };
  try {
    for await (const { lineNo, value } of readJsonlLines(file.path, stats)) {
      for (const m of normalizeEntry(value, ctx, lineNo)) {
        if (m.kind === 'meta') continue; // nothing downstream needs meta rows
        if (m.version) bump(versions, m.version);
        for (const t of m.toolUses ?? []) if (t.id) toolUses.push([t.id, t]);
        messages.push(m);
      }
    }
  } catch (e) {
    return { messages, toolUses, versions, error: (e as NodeJS.ErrnoException).code ?? String(e) };
  }
  return { messages, toolUses, versions };
}

export function runDetectors(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing {
  return {
    temper: detectTemper(ctx),
    selfCorrections: detectSelfCorrections(ctx),
    groveling: detectGroveling(ctx),
    interruptions: detectInterruptions(ctx),
    rejections: detectRejections(ctx),
    typos: detectTypos(ctx),
    abandonedProjects: detectAbandonedProjects(ctx),
    politeness: detectPoliteness(ctx),
    rageRetries: detectRageRetries(ctx),
    lateNight: detectLateNight(ctx),
    vague: detectVague(ctx),
    yesMan: detectYesMan(ctx),
    contextBankruptcy: detectContextBankruptcy(ctx),
  };
}

/** Returns undefined when no transcripts/prompts are found. Never throws for "not found". */
export async function loadClaudeStats(opts: LoadClaudeOptions): Promise<ClaudeStats | undefined> {
  const { logger } = opts;
  const t0 = Date.now();

  const { roots, invalidFlag } = resolveClaudeRoots({ claudeDir: opts.claudeDir });
  if (invalidFlag) {
    logger.warn(`--claude-dir ${invalidFlag} is not a Claude config or projects directory; skipping Claude Code transcripts.`);
    return undefined;
  }
  if (!roots.length) {
    logger.verbose('Claude: no Claude Code config directory found');
    return undefined;
  }
  logger.verbose(`Claude: roots ${roots.map((r) => `${shortenHome(r.dir)} (${r.source})`).join(', ')}`);

  const { files, skippedByMtime, permissionErrors } = await listTranscriptFiles(roots, opts.range);
  logger.verbose(`Claude: ${files.length} transcript files, ${skippedByMtime} skipped by mtime`);
  if (!files.length) return undefined;

  const readStats: ReadStats = { malformed: 0, lines: 0 };
  let readErrors = permissionErrors;
  const results = await promisePool(files, 6, (f) => readFile(f, readStats));

  // merge in deterministic (sorted path) order so "first uuid wins" is stable
  const messages: ClaudeMessage[] = [];
  const toolUses = new Map<string, ToolUseRef>();
  const versions = new Map<string, number>();
  for (const r of results) {
    if (r.error) readErrors++;
    for (const m of r.messages) messages.push(m);
    for (const [id, t] of r.toolUses) if (!toolUses.has(id)) toolUses.set(id, t);
    for (const [v, n] of r.versions) bump(versions, v, n);
  }

  const { sessions, prompts, duplicateRows } = buildSessions(messages, opts.range);
  logger.verbose(
    `Claude: ${readStats.lines} lines, ${readStats.malformed} malformed, ${duplicateRows} duplicate rows, ${readErrors} unreadable files`,
  );
  if (!sessions.length || !prompts.length) {
    logger.verbose('Claude: no human prompts in range');
    return undefined;
  }

  const ctx = buildContext(sessions, prompts, toolUses, opts.quotes);
  const baseline = computeBaseline(ctx);
  const embarrassing = runDetectors(ctx);

  let start = Infinity;
  let end = -Infinity;
  for (const s of sessions) {
    start = Math.min(start, s.start.getTime());
    end = Math.max(end, s.end.getTime());
  }

  const partial: Omit<ClaudeStats, 'highlights'> = {
    meta: {
      filesScanned: files.length,
      sessions: sessions.length,
      malformedLines: readStats.malformed,
      dateRange: { start: new Date(start).toISOString(), end: new Date(end).toISOString() },
      quotesIncluded: opts.quotes,
      versions: [...versions.entries()]
        .sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))
        .slice(0, 3)
        .map(([v]) => v),
    },
    ...baseline,
    embarrassing,
    shame: buildShame(embarrassing, prompts.length),
  };
  const stats: ClaudeStats = { ...partial, highlights: generateClaudeHighlights(partial) };

  logger.log(
    `Reading Claude Code transcripts from ${roots.map((r) => shortenHome(r.dir)).join(', ')} ` +
      `(${sessions.length} sessions, ${baseline.totals.projects} projects)`,
  );
  logger.verbose(`Claude: analyzed ${prompts.length} prompts in ${Date.now() - t0} ms`);
  return stats;
}
