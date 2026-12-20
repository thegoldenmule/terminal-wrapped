/**
 * Internal normalized types for the Claude Code transcript source.
 * These never leave the CLI; the public output is Testimony (analytics/models.ts).
 */

export type ClaudeMessageKind =
  | 'human_prompt'
  | 'slash_command'
  | 'bash_input'
  | 'interrupt'
  | 'tool_result'
  | 'meta'
  | 'assistant'
  | 'compaction';

export interface ClaudeUsage {
  input: number;
  output: number;
  cacheCreation: number;
  cacheRead: number;
}

export interface ToolUseRef {
  id: string;
  name: string;
  bashBase?: string;
}

export interface ToolResultRef {
  toolUseId: string;
  isError: boolean;
  rejected: boolean;
  interrupted: boolean;
}

export interface GrovelFlags {
  absolutelyRight: boolean;
  apology: boolean;
  goodCatch: boolean;
}

export interface ClaudeMessage {
  /** entry uuid, or `${path}:${lineNo}` if missing */
  uuid: string;
  /** entry.sessionId ?? parentSessionId ?? file basename */
  sessionId: string;
  kind: ClaudeMessageKind;
  timestamp: Date;
  cwd?: string;
  /** encoded project directory name (fallback for project when no cwd) */
  projectDir: string;
  /** entry.isSidechain || file.isSubagent */
  isSidechain: boolean;
  /** true when this row came from a subagents/ file */
  fromSubagentFile: boolean;
  /** path of the transcript file (for subagent run counting) */
  file: string;
  version?: string;
  /** human_prompt only: wrapper-stripped, <= 4000 chars */
  text?: string;
  /** human_prompt only: length of the full stripped text */
  chars?: number;
  /** human_prompt only: whitespace-separated word count of the full stripped text */
  words?: number;
  source?: 'typed' | 'rejection_feedback';
  hasImage?: boolean;
  /** human_prompt only: pasted content was stripped, or a paste placeholder was present */
  hasPaste?: boolean;
  /** e.g. "/clear" */
  slashCommand?: string;
  /** assistant dedupe key: message.id ?? requestId ?? uuid */
  messageKey?: string;
  model?: string;
  usage?: ClaudeUsage;
  costUsd?: number;
  toolUses?: ToolUseRef[];
  grovel?: GrovelFlags;
  toolResults?: ToolResultRef[];
}

export interface HumanPrompt {
  uuid: string;
  sessionId: string;
  /** display project name */
  project: string;
  timestamp: Date;
  text: string;
  normalized: string;
  words: number;
  chars: number;
  hasImage: boolean;
  hasPaste: boolean;
  source: 'typed' | 'rejection_feedback';
  /** main-chain effort until the next human prompt */
  turn: { outputTokens: number; toolCalls: number };
}

export interface ClaudeSession {
  sessionId: string;
  /** grouping key: cwd ?? projectDir */
  projectKey: string;
  /** display project name (basename, disambiguated on collision) */
  project: string;
  cwd?: string;
  start: Date;
  end: Date;
  /** sum of gaps < 30 min */
  activeMinutes: number;
  /** in-range, deduped, sorted */
  messages: ClaudeMessage[];
  prompts: HumanPrompt[];
  interrupts: number;
  endedOnInterrupt: boolean;
}
