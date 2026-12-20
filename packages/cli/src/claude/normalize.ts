/**
 * Classify raw transcript entries into normalized ClaudeMessages.
 * Only user / assistant / system rows are considered. Raw content (tool
 * outputs, tool inputs, assistant text, thinking) is never retained.
 */
import * as path from 'path';
import type { ClaudeMessage, ClaudeUsage, GrovelFlags, ToolResultRef, ToolUseRef } from './models';
import { countWords, stripWrappers, truncate } from './text';

export interface FileContext {
  path: string;
  projectDir: string;
  isSubagent: boolean;
  parentSessionId?: string;
}

export const MAX_PROMPT_CHARS = 4000;

const REJECTION_TEXT_RE = /^The user doesn't want to (proceed with this tool use|take this action)|tool use was rejected/i;
const REJECTION_RESULT_RE = /User rejected tool use|doesn't want to proceed/i;
const FEEDBACK_MARKER = 'the user said:\n';
const META_MARKERS_RE =
  /<local-command-stdout|<local-command-stderr|<local-command-caveat|<bash-stdout|<bash-stderr|<user-memory-input|<task-notification|<command-message/;
const META_PREFIX_RE = /^(Caveat: The messages below were generated|This session is being continued from a previous conversation)/;
const SINGLE_WRAPPER_RE = /^<([a-z][\w-]*)[^>]*>[\s\S]*<\/\1>$/;
/** Text injected by other agents, peers or the harness, even when the row looks typed. */
const INJECTED_PREFIX_RE =
  /^(Here is a note offered by a side agent|Another Claude session sent a message|\[SYSTEM NOTIFICATION|<agent-message|<artifact-content-authored-by-others)/;
const PASTED_CONTENT_RE = /<pasted_content\b[^>]*>[\s\S]*?(?:<\/pasted_content>|$)/gi;
const PASTE_PLACEHOLDER_RE = /\[Pasted text #\d+/;
const IMAGE_PLACEHOLDER_RE = /\[Image #\d+\]/;
/** promptSource values that mean a person typed the prompt. Absent = older transcript, accepted. */
const TYPED_SOURCES = new Set(['typed', 'queued']);

const ABSOLUTELY_RIGHT_RE = /you('|’)?re absolutely right/i;
const APOLOGY_RE = /\b(I apologi[sz]e|my apologies|sorry (about|for) (that|the confusion))\b/i;
const GOOD_CATCH_RE = /\b(good|great|nice) catch\b/i;

type Block = Record<string, unknown>;

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function blocksOf(content: unknown): Block[] {
  return Array.isArray(content) ? (content.filter((b) => b && typeof b === 'object') as Block[]) : [];
}

/** Text of a string or of the text blocks of an array, joined with "\n". */
function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  return blocksOf(content)
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('\n');
}

function parseTimestamp(v: unknown): Date | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

const PRELUDE_CMDS = new Set(['cd', 'pushd', 'popd', 'export', 'set', 'source', '.', 'true', 'unset']);

function firstToken(segment: string): string | undefined {
  for (const raw of segment.trim().split(/\s+/)) {
    if (!raw) continue;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(raw)) continue;
    if (raw === 'sudo' || raw === 'env' || raw === 'time' || raw === 'command' || raw === 'nohup') continue;
    const tok = raw.replace(/^[('"]+|[;)'"]+$/g, '');
    if (!tok) continue;
    const base = path.posix.basename(tok);
    return /^[\w.+-]{1,40}$/.test(base) ? base : undefined;
  }
  return undefined;
}

/**
 * Base command of a Bash tool call: first token after VAR=val / sudo, skipping
 * leading `cd dir &&` style preludes so "cd repo && git status" counts as git.
 */
export function bashBaseOf(command: string): string | undefined {
  const segments = command.split(/&&|\|\||;|\n/);
  let fallback: string | undefined;
  for (const seg of segments) {
    const base = firstToken(seg);
    if (!base) continue;
    if (PRELUDE_CMDS.has(base)) {
      fallback ??= base;
      continue;
    }
    return base;
  }
  return fallback;
}

interface Common {
  uuid: string;
  sessionId: string;
  timestamp: Date;
  cwd?: string;
  projectDir: string;
  isSidechain: boolean;
  fromSubagentFile: boolean;
  file: string;
  version?: string;
}

/**
 * Normalize one raw JSONL entry. Returns 0..2 messages (a rejected tool result
 * with typed feedback yields the tool_result plus a rejection_feedback prompt).
 */
export function normalizeEntry(raw: Record<string, unknown>, file: FileContext, lineNo: number): ClaudeMessage[] {
  const type = raw.type;
  if (type !== 'user' && type !== 'assistant' && type !== 'system') return [];

  const timestamp = parseTimestamp(raw.timestamp);
  if (!timestamp) return [];

  const common: Common = {
    uuid: str(raw.uuid) ?? `${file.path}:${lineNo}`,
    sessionId:
      str(raw.sessionId) ?? file.parentSessionId ?? path.basename(file.path, '.jsonl'),
    timestamp,
    cwd: str(raw.cwd) || undefined,
    projectDir: file.projectDir,
    isSidechain: raw.isSidechain === true || file.isSubagent,
    fromSubagentFile: file.isSubagent,
    file: file.path,
    version: str(raw.version),
  };

  if (type === 'system') {
    return raw.subtype === 'compact_boundary' ? [{ ...common, kind: 'compaction' }] : [];
  }

  const message = (raw.message && typeof raw.message === 'object' ? raw.message : {}) as Record<string, unknown>;

  if (type === 'assistant') {
    // "<synthetic>" rows are client-side API error placeholders, not model output
    if (message.model === '<synthetic>') return [{ ...common, kind: 'meta' }];
    return [normalizeAssistant(raw, message, common)];
  }
  return normalizeUser(raw, message, common);
}

function normalizeAssistant(raw: Record<string, unknown>, message: Record<string, unknown>, common: Common): ClaudeMessage {
  const out: ClaudeMessage = {
    ...common,
    kind: 'assistant',
    messageKey: str(message.id) ?? str(raw.requestId) ?? common.uuid,
  };
  const model = str(message.model);
  if (model && model !== '<synthetic>') out.model = model;

  const u = message.usage as Record<string, unknown> | undefined;
  if (u && typeof u === 'object' && model !== '<synthetic>') {
    const usage: ClaudeUsage = {
      input: num(u.input_tokens),
      output: num(u.output_tokens),
      cacheCreation: num(u.cache_creation_input_tokens),
      cacheRead: num(u.cache_read_input_tokens),
    };
    if (usage.input || usage.output || usage.cacheCreation || usage.cacheRead) out.usage = usage;
  }
  if (typeof raw.costUSD === 'number' && Number.isFinite(raw.costUSD)) out.costUsd = raw.costUSD;

  const toolUses: ToolUseRef[] = [];
  const grovel: GrovelFlags = { absolutelyRight: false, apology: false, goodCatch: false };
  const content = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : blocksOf(message.content);
  for (const b of content) {
    if (b.type === 'tool_use') {
      const name = str(b.name) ?? 'unknown';
      const ref: ToolUseRef = { id: str(b.id) ?? '', name };
      const input = b.input as Record<string, unknown> | undefined;
      if (name === 'Bash' && input && typeof input.command === 'string') {
        const base = bashBaseOf(input.command);
        if (base) ref.bashBase = base;
      }
      toolUses.push(ref);
    } else if (b.type === 'text' && typeof b.text === 'string') {
      // text blocks only — never thinking
      if (ABSOLUTELY_RIGHT_RE.test(b.text)) grovel.absolutelyRight = true;
      if (APOLOGY_RE.test(b.text)) grovel.apology = true;
      if (GOOD_CATCH_RE.test(b.text)) grovel.goodCatch = true;
    }
  }
  if (toolUses.length) out.toolUses = toolUses;
  if (grovel.absolutelyRight || grovel.apology || grovel.goodCatch) out.grovel = grovel;
  return out;
}

function normalizeUser(raw: Record<string, unknown>, message: Record<string, unknown>, common: Common): ClaudeMessage[] {
  const content = message.content;
  const blocks = blocksOf(content);

  // 1. tool results
  const resultBlocks = blocks.filter((b) => b.type === 'tool_result');
  if (resultBlocks.length) {
    const tur = raw.toolUseResult;
    const turString = typeof tur === 'string' ? tur : undefined;
    const interrupted = !!tur && typeof tur === 'object' && (tur as Record<string, unknown>).interrupted === true;
    const out: ClaudeMessage[] = [];
    const toolResults: ToolResultRef[] = [];
    let feedback: string | undefined;
    for (const b of resultBlocks) {
      const isError = b.is_error === true;
      const text = contentText(b.content);
      const rejected =
        (isError && REJECTION_TEXT_RE.test(text.trim())) || (!!turString && REJECTION_RESULT_RE.test(turString));
      toolResults.push({ toolUseId: str(b.tool_use_id) ?? '', isError, rejected, interrupted });
      if (rejected && feedback === undefined) {
        const idx = text.indexOf(FEEDBACK_MARKER);
        if (idx >= 0) feedback = text.slice(idx + FEEDBACK_MARKER.length).trim();
      }
    }
    out.push({ ...common, kind: 'tool_result', toolResults });
    // Feedback typed into a permission dialog is human. Subagent prompts never count.
    if (feedback && !common.isSidechain) {
      const clean = stripWrappers(feedback);
      if (clean) {
        out.push({
          ...common,
          uuid: `${common.uuid}:feedback`,
          kind: 'human_prompt',
          source: 'rejection_feedback',
          text: truncate(clean, MAX_PROMPT_CHARS),
          chars: clean.length,
          words: countWords(clean),
          hasImage: false,
        });
      }
    }
    return out;
  }

  // 2. sidechain / subagent: prompts are written by the parent agent
  if (common.isSidechain) return [{ ...common, kind: 'meta' }];

  // 3. harness-injected rows
  if (raw.isMeta === true || raw.isCompactSummary === true || raw.isVisibleInTranscriptOnly === true) {
    return [{ ...common, kind: 'meta' }];
  }

  // 4. non-human origin (peer sessions, hooks, tasks...)
  const origin = raw.origin as Record<string, unknown> | undefined;
  if (origin && typeof origin === 'object' && origin.kind !== 'human') return [{ ...common, kind: 'meta' }];

  // 4b. accepted suggestions, SDK and system prompts were not typed by a person
  const promptSource = raw.promptSource;
  if (typeof promptSource === 'string' && !TYPED_SOURCES.has(promptSource)) return [{ ...common, kind: 'meta' }];

  // 5. extract text
  const rawText = contentText(content);
  let hasImage = blocks.some((b) => b.type === 'image');
  const noReminders = rawText.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/gi, '');
  let hasPaste = false;
  const noPaste = noReminders.replace(PASTED_CONTENT_RE, () => {
    hasPaste = true;
    return ' ';
  });
  const trimmed = noPaste.trim();
  if (hasPaste && !trimmed) return [{ ...common, kind: 'meta' }];
  if (PASTE_PLACEHOLDER_RE.test(trimmed)) hasPaste = true;
  if (IMAGE_PLACEHOLDER_RE.test(trimmed)) hasImage = true;
  if (INJECTED_PREFIX_RE.test(trimmed)) return [{ ...common, kind: 'meta' }];

  // 6. interrupts
  if (trimmed.startsWith('[Request interrupted by user')) return [{ ...common, kind: 'interrupt' }];

  // 7. slash commands
  if (trimmed.includes('<command-name>')) {
    const m = /<command-name>\s*(.*?)\s*<\/command-name>/s.exec(trimmed);
    let name = m ? m[1].trim() : '';
    if (name && !name.startsWith('/')) name = `/${name}`;
    if (!/^\/[\w:.-]{1,40}$/.test(name)) name = '';
    return [{ ...common, kind: 'slash_command', slashCommand: name || undefined }];
  }

  // 8. bash mode
  if (trimmed.startsWith('<bash-input>')) return [{ ...common, kind: 'bash_input' }];

  // 9. wrappers / harness text
  if (META_MARKERS_RE.test(trimmed) || META_PREFIX_RE.test(trimmed) || SINGLE_WRAPPER_RE.test(trimmed)) {
    return [{ ...common, kind: 'meta' }];
  }

  // 10. human prompt
  const clean = stripWrappers(trimmed);
  if (!clean) return [{ ...common, kind: 'meta', hasImage: hasImage || undefined }];
  return [
    {
      ...common,
      kind: 'human_prompt',
      source: 'typed',
      text: truncate(clean, MAX_PROMPT_CHARS),
      chars: clean.length,
      words: countWords(clean),
      hasImage,
      ...(hasPaste ? { hasPaste: true } : {}),
    },
  ];
}
