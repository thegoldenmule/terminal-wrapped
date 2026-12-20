/**
 * Claude Code transcript source — entry point.
 * STUB: signature is the contract with cli.ts; body owned by the Claude task.
 */
import type { ClaudeStats } from '../analytics/models';
import type { DateRange } from '../util/dateRange';
import type { Logger } from '../util/logger';

export interface LoadClaudeOptions {
  /** --claude-dir: a Claude config dir (contains projects/) or the projects dir itself */
  claudeDir?: string;
  range: DateRange;
  /** false under --no-quotes: omit every Receipt.quote */
  quotes: boolean;
  logger: Logger;
}

/** Returns undefined when no transcripts/prompts are found. Never throws for "not found". */
export async function loadClaudeStats(opts: LoadClaudeOptions): Promise<ClaudeStats | undefined> {
  void opts;
  return undefined;
}
