/**
 * Claude Code transcripts: the witness.
 * roots -> files -> stream + normalize -> sessions -> sightings + misspellings
 */
import type { Testimony } from '../analytics/models';
import type { DateRange } from '../util/dateRange';
import type { Logger } from '../util/logger';
import { listTranscriptFiles, resolveClaudeRoots, shortenHome, type TranscriptFile } from './discovery';
import type { ClaudeMessage } from './models';
import { normalizeEntry } from './normalize';
import { promisePool, readJsonlLines, type ReadStats } from './reader';
import { buildSessions, type BuildResult } from './sessions';
import { buildGateContext, gateReason, type GateRule } from './gate';
import { findMisspellings } from './misspellings';
import { findCandidates, managementTally, pickCandidates, toSighting } from './sightings';

export interface LoadTestimonyOptions {
  /** --claude-dir: a Claude config dir (contains projects/) or the projects dir itself */
  claudeDir?: string;
  /** unbounded unless the user passed date flags */
  range: DateRange;
  /** false under --no-quotes: omit every Sighting.quote and Sighting.quotes, and the misspellings */
  quotes: boolean;
  logger: Logger;
}

interface FileResult {
  messages: ClaudeMessage[];
  error?: string;
}

async function readFile(file: TranscriptFile, stats: ReadStats): Promise<FileResult> {
  const messages: ClaudeMessage[] = [];
  const ctx = { path: file.path, projectDir: file.projectDir, isSubagent: file.isSubagent, parentSessionId: file.parentSessionId };
  try {
    for await (const { lineNo, value } of readJsonlLines(file.path, stats)) {
      for (const m of normalizeEntry(value, ctx, lineNo)) {
        if (m.kind !== 'meta') messages.push(m); // nothing downstream needs meta rows
      }
    }
  } catch (e) {
    return { messages, error: (e as NodeJS.ErrnoException).code ?? String(e) };
  }
  return { messages };
}

/** Every session and typed prompt in range. Undefined when there are none. Never throws for "not found". */
export async function readTranscripts(
  opts: Pick<LoadTestimonyOptions, 'claudeDir' | 'range' | 'logger'>,
): Promise<BuildResult | undefined> {
  const { logger } = opts;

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
  for (const r of results) {
    if (r.error) readErrors++;
    for (const m of r.messages) messages.push(m);
  }

  const built = buildSessions(messages, opts.range);
  logger.verbose(
    `Claude: ${readStats.lines} lines, ${readStats.malformed} malformed, ${built.duplicateRows} duplicate rows, ${readErrors} unreadable files`,
  );
  if (!built.prompts.length) {
    logger.verbose('Claude: no human prompts in range');
    return undefined;
  }
  return built;
}

export interface TestimonyDiagnostics {
  prompts: number;
  eligible: number;
  rejected: Record<GateRule, number>;
  candidates: number;
  misspellings: number;
}

/** Without sightings, this many different misspellings are worth a testimony of their own (the web needs 8 for its slide). */
export const MIN_MISSPELLINGS_ALONE = 8;

/** Window the transcripts actually cover: first to last in-range message. */
function observedWindow(built: BuildResult): { from: string; to: string } {
  let from = Infinity;
  let to = -Infinity;
  for (const s of built.sessions) {
    from = Math.min(from, s.start.getTime());
    to = Math.max(to, s.end.getTime());
  }
  return { from: new Date(from).toISOString(), to: new Date(to).toISOString() };
}

/** Gate, type and pick. Exported for tests and tuning; emits only Testimony-safe fields. */
export function buildTestimony(
  built: BuildResult,
  quotes: boolean,
): { testimony: Testimony | undefined; diagnostics: TestimonyDiagnostics } {
  const ctx = buildGateContext(built.sessions);
  const rejected: Record<GateRule, number> = {
    shape: 0, chars: 0, secret: 0, 'unknown-word': 0, 'proper-noun': 0, pronoun: 0, sensitive: 0,
  };
  const eligible = built.prompts.filter((p) => {
    const reason = gateReason(p, ctx);
    if (reason) rejected[reason]++;
    return reason === null;
  });
  const candidates = findCandidates(eligible);
  const picks = pickCandidates(candidates);
  const misspellings = quotes ? findMisspellings(built.prompts, ctx) : [];
  const diagnostics = {
    prompts: built.prompts.length, eligible: eligible.length, rejected, candidates: candidates.length, misspellings: misspellings.length,
  };
  const found = misspellings.length ? { misspellings } : {};
  if (picks.length < 3) {
    const alone = misspellings.length >= MIN_MISSPELLINGS_ALONE;
    return { testimony: alone ? { observed: observedWindow(built), sightings: [], ...found } : undefined, diagnostics };
  }
  // counts only, so every prompt of the type counts, gated out or not
  const tally = managementTally(built.prompts);
  return {
    testimony: {
      observed: observedWindow(built),
      sightings: picks.map((c) => toSighting(c, quotes, candidates, tally)),
      ...found,
    },
    diagnostics,
  };
}

/** 3-5 funny prompts that pass the safety gate and the words misspelled along the way, or undefined. */
export async function loadTestimony(opts: LoadTestimonyOptions): Promise<Testimony | undefined> {
  const built = await readTranscripts(opts);
  if (!built) return undefined;
  const { testimony, diagnostics: d } = buildTestimony(built, opts.quotes);
  opts.logger.verbose(
    `Claude: ${d.eligible} of ${d.prompts} prompts passed the safety gate, ${d.candidates} candidates, ` +
      `${testimony?.sightings.length ?? 0} sightings, ${d.misspellings} misspellings`,
  );
  return testimony;
}
