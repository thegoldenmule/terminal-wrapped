/**
 * Analysis context shared by every detector, plus the receipt builder.
 */
import type { Receipt } from '../analytics/models';
import { cleanProse, sanitizeQuote } from '../analytics/text';
import type { ClaudeSession, HumanPrompt, ToolUseRef } from './models';

export interface ReceiptInput {
  /** raw prompt text; becomes a sanitized quote only when quotes are enabled */
  text?: string;
  at?: Date;
  label: string;
  metric?: string;
}

export interface ClaudeAnalysisContext {
  sessions: ClaudeSession[];
  /** sorted by time */
  prompts: HumanPrompt[];
  /** newest in-range timestamp (deterministic, never Date.now()) */
  referenceDate: Date;
  quotes: boolean;
  /** toolUseId -> tool use (global; ids are unique) */
  toolUses: Map<string, ToolUseRef>;
  receipt(p: ReceiptInput): Receipt;
  /** memoized cleanProse(prompt.text) */
  prose(p: HumanPrompt): string;
}

export const MAX_RECEIPTS = 5;

/** Sanitize free text for output. Returns undefined when nothing is left. */
export function safeText(text: string, max = 140): string | undefined {
  const q = sanitizeQuote(text, { max }).trim();
  return q ? q : undefined;
}

export function makeReceipt(p: ReceiptInput, quotes: boolean): Receipt {
  const r: Receipt = { source: 'claude', label: p.label };
  if (quotes && p.text) {
    const q = safeText(p.text);
    if (q) r.quote = q;
  }
  if (p.metric) r.metric = p.metric;
  if (p.at) r.at = p.at.toISOString();
  return r;
}

export function buildContext(
  sessions: ClaudeSession[],
  prompts: HumanPrompt[],
  toolUses: Map<string, ToolUseRef>,
  quotes: boolean,
): ClaudeAnalysisContext {
  let ref = 0;
  for (const s of sessions) ref = Math.max(ref, s.end.getTime());
  const proseCache = new WeakMap<HumanPrompt, string>();
  return {
    sessions,
    prompts,
    referenceDate: new Date(ref),
    quotes,
    toolUses,
    receipt: (p) => makeReceipt(p, quotes),
    prose: (p) => {
      let v = proseCache.get(p);
      if (v === undefined) {
        v = cleanProse(p.text);
        proseCache.set(p, v);
      }
      return v;
    },
  };
}
