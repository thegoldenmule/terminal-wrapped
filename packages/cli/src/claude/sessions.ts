/**
 * Turn normalized messages into deduped, in-range sessions and human prompts.
 */
import * as path from 'path';
import { isInRange, type DateRange } from '../util/dateRange';
import type { ClaudeMessage, ClaudeSession, HumanPrompt } from './models';
import { normalizePrompt } from './text';

const ACTIVE_GAP_MS = 30 * 60 * 1000;

/** "-home-me-side-project" -> "side-project"-ish best effort (lossy encoding). */
export function decodeProjectDir(dir: string): string {
  const parts = dir.split('-').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : dir || 'unknown';
}

export interface BuildResult {
  sessions: ClaudeSession[];
  prompts: HumanPrompt[];
  duplicateRows: number;
}

/**
 * - global uuid dedupe (first wins; callers pass messages in deterministic file order)
 * - duplicate human prompts (same session, timestamp and text) dropped
 * - out-of-range rows dropped; sessions with no in-range rows dropped
 */
export function buildSessions(messages: ClaudeMessage[], range: DateRange): BuildResult {
  const seen = new Set<string>();
  const seenPrompt = new Set<string>();
  let duplicateRows = 0;
  const bySession = new Map<string, ClaudeMessage[]>();

  for (const m of messages) {
    if (seen.has(m.uuid)) {
      duplicateRows++;
      continue;
    }
    seen.add(m.uuid);
    if (m.kind === 'human_prompt') {
      const k = `${m.sessionId}|${m.timestamp.getTime()}|${m.text}`;
      if (seenPrompt.has(k)) {
        duplicateRows++;
        continue;
      }
      seenPrompt.add(k);
    }
    if (!isInRange(m.timestamp, range)) continue;
    let arr = bySession.get(m.sessionId);
    if (!arr) bySession.set(m.sessionId, (arr = []));
    arr.push(m);
  }

  // Resolve project keys and display names (basename; parent/basename on collision).
  const sessionKeys = new Map<string, { key: string; cwd?: string; projectDir: string }>();
  for (const [sid, arr] of bySession) {
    const main = arr.find((m) => !m.isSidechain && m.cwd) ?? arr.find((m) => m.cwd);
    const cwd = main?.cwd;
    sessionKeys.set(sid, { key: cwd ?? `dir:${arr[0].projectDir}`, cwd, projectDir: arr[0].projectDir });
  }
  const displayNames = resolveDisplayNames([...sessionKeys.values()]);

  const sessions: ClaudeSession[] = [];
  for (const [sessionId, arr] of bySession) {
    arr.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const keyInfo = sessionKeys.get(sessionId)!;
    const project = displayNames.get(keyInfo.key)!;
    sessions.push(buildSession(sessionId, keyInfo.key, project, keyInfo.cwd, arr));
  }
  sessions.sort((a, b) => a.start.getTime() - b.start.getTime() || a.sessionId.localeCompare(b.sessionId));
  const prompts = sessions
    .flatMap((s) => s.prompts)
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  return { sessions, prompts, duplicateRows };
}

function resolveDisplayNames(infos: { key: string; cwd?: string; projectDir: string }[]): Map<string, string> {
  const unique = new Map<string, { cwd?: string; projectDir: string }>();
  for (const i of infos) if (!unique.has(i.key)) unique.set(i.key, i);
  const base = new Map<string, string>();
  for (const [key, i] of unique) {
    base.set(key, i.cwd ? path.basename(i.cwd) || i.cwd : decodeProjectDir(i.projectDir));
  }
  const counts = new Map<string, number>();
  for (const b of base.values()) counts.set(b, (counts.get(b) ?? 0) + 1);
  const out = new Map<string, string>();
  for (const [key, i] of unique) {
    const b = base.get(key)!;
    if ((counts.get(b) ?? 0) > 1 && i.cwd) {
      const parent = path.basename(path.dirname(i.cwd));
      out.set(key, parent ? `${parent}/${b}` : b);
    } else {
      out.set(key, b);
    }
  }
  return out;
}

function buildSession(sessionId: string, projectKey: string, project: string, cwd: string | undefined, messages: ClaudeMessage[]): ClaudeSession {
  let activeMs = 0;
  for (let i = 1; i < messages.length; i++) {
    const gap = messages[i].timestamp.getTime() - messages[i - 1].timestamp.getTime();
    if (gap > 0 && gap < ACTIVE_GAP_MS) activeMs += gap;
  }

  const prompts: HumanPrompt[] = [];
  let current: HumanPrompt | null = null;
  let currentKeys = new Map<string, number>();
  let interrupts = 0;
  let lastSignal: 'interrupt' | 'rejected' | 'prompt' | null = null;

  for (const m of messages) {
    if (m.kind === 'human_prompt' && !m.isSidechain && m.text) {
      current = {
        uuid: m.uuid,
        sessionId,
        project,
        timestamp: m.timestamp,
        text: m.text,
        normalized: normalizePrompt(m.text),
        words: m.words ?? 0,
        chars: m.chars ?? m.text.length,
        hasImage: !!m.hasImage,
        hasPaste: !!m.hasPaste,
        source: m.source ?? 'typed',
        turn: { outputTokens: 0, toolCalls: 0 },
      };
      currentKeys = new Map();
      prompts.push(current);
      if (current.source === 'typed') lastSignal = 'prompt';
      continue;
    }
    if (m.kind === 'interrupt' && !m.isSidechain) {
      interrupts++;
      lastSignal = 'interrupt';
      continue;
    }
    if (m.kind === 'tool_result' && m.toolResults?.some((r) => r.rejected)) {
      lastSignal = 'rejected';
      continue;
    }
    if (m.kind === 'assistant' && !m.isSidechain && current) {
      if (m.toolUses) current.turn.toolCalls += m.toolUses.length;
      if (m.usage && m.messageKey) {
        // split rows repeat usage: count each message once, at its max
        const prev = currentKeys.get(m.messageKey) ?? 0;
        if (m.usage.output > prev) {
          current.turn.outputTokens += m.usage.output - prev;
          currentKeys.set(m.messageKey, m.usage.output);
        }
      }
    }
  }

  return {
    sessionId,
    projectKey,
    project,
    cwd,
    start: messages[0].timestamp,
    end: messages[messages.length - 1].timestamp,
    activeMinutes: Math.round(activeMs / 60000),
    messages,
    prompts,
    interrupts,
    endedOnInterrupt: lastSignal === 'interrupt' || lastSignal === 'rejected',
  };
}
