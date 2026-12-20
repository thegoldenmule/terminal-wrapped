/**
 * Behavioral detectors: groveling, interruptions, rejections, abandoned
 * projects, context bankruptcy, rage retries, vague prompts, yes-man.
 */
import type { ClaudeEmbarrassing, Receipt } from '../../analytics/models';
import type { ClaudeAnalysisContext } from '../context';
import { MAX_RECEIPTS } from '../context';
import type { HumanPrompt } from '../models';
import { ACK, VAGUE, bump, fmt, localDate, similarity, topN } from '../text';
import { toolDisplayName } from './baseline';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

// --------------------------------------------------------------- groveling
export function detectGroveling(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['groveling'] {
  const right = new Set<string>();
  const sorry = new Set<string>();
  const catchKeys = new Set<string>();
  const receiptPrompts: HumanPrompt[] = [];
  const usedPrompts = new Set<string>();

  for (const s of ctx.sessions) {
    let lastPrompt: HumanPrompt | null = null;
    const promptByUuid = new Map(s.prompts.map((p) => [p.uuid, p]));
    for (const m of s.messages) {
      if (m.kind === 'human_prompt' && !m.isSidechain) {
        lastPrompt = promptByUuid.get(m.uuid) ?? lastPrompt;
        continue;
      }
      // main chain only: the human was the one being agreed with
      if (m.kind !== 'assistant' || m.isSidechain || !m.grovel || !m.messageKey) continue;
      const k = m.messageKey;
      if (m.grovel.absolutelyRight && !right.has(k)) {
        right.add(k);
        if (lastPrompt && !usedPrompts.has(lastPrompt.uuid)) {
          usedPrompts.add(lastPrompt.uuid);
          receiptPrompts.push(lastPrompt);
        }
      }
      if (m.grovel.apology) sorry.add(k);
      if (m.grovel.goodCatch) catchKeys.add(k);
    }
  }
  receiptPrompts.sort((a, b) => a.chars - b.chars || b.timestamp.getTime() - a.timestamp.getTime());
  return {
    absolutelyRight: right.size,
    apologies: sorry.size,
    goodCatch: catchKeys.size,
    receipts: receiptPrompts.slice(0, MAX_RECEIPTS).map((p) =>
      ctx.receipt({ text: p.text, at: p.timestamp, label: p.project, metric: `→ "You're absolutely right!"` }),
    ),
  };
}

// ------------------------------------------------------------ interruptions
export function detectInterruptions(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['interruptions'] {
  let count = 0;
  let sessionsAffected = 0;
  let rageQuits = 0;
  let maxInSession: ClaudeEmbarrassing['interruptions']['maxInSession'] = null;
  const receipts: { r: Receipt; at: number }[] = [];

  for (const s of ctx.sessions) {
    if (s.interrupts > 0) {
      count += s.interrupts;
      sessionsAffected++;
      if (!maxInSession || s.interrupts > maxInSession.count) {
        maxInSession = { count: s.interrupts, where: s.project, at: s.start.toISOString() };
      }
    }
    if (s.endedOnInterrupt) rageQuits++;

    let lastAssistantTool: string | null | undefined; // undefined = no assistant yet; null = mid-reply
    let pending: { at: number; what: string } | null = null;
    const promptByUuid = new Map(s.prompts.map((p) => [p.uuid, p]));
    for (const m of s.messages) {
      if (m.isSidechain) continue;
      if (m.kind === 'assistant') {
        lastAssistantTool = m.toolUses?.length ? m.toolUses[m.toolUses.length - 1].name : null;
      } else if (m.kind === 'interrupt') {
        const what = lastAssistantTool ? `after interrupting ${toolDisplayName(lastAssistantTool)}` : 'after interrupting Claude mid-reply';
        pending = { at: m.timestamp.getTime(), what };
      } else if (m.kind === 'human_prompt' && pending) {
        const p = promptByUuid.get(m.uuid);
        if (p && p.source === 'typed' && m.timestamp.getTime() - pending.at <= 5 * MIN) {
          receipts.push({ r: ctx.receipt({ text: p.text, at: p.timestamp, label: p.project, metric: pending.what }), at: p.timestamp.getTime() });
        }
        pending = null;
      }
    }
  }
  receipts.sort((a, b) => b.at - a.at);
  return { count, sessionsAffected, maxInSession, rageQuits, receipts: receipts.slice(0, MAX_RECEIPTS).map((x) => x.r) };
}

// --------------------------------------------------------------- rejections
export function detectRejections(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['rejections'] {
  let count = 0;
  const byTool = new Map<string, number>();
  const commands = new Map<string, number>();
  const feedback: { p: HumanPrompt; what?: string }[] = [];

  for (const s of ctx.sessions) {
    const promptByUuid = new Map(s.prompts.map((p) => [p.uuid, p]));
    let lastRejected: string | undefined;
    for (const m of s.messages) {
      if (m.kind === 'tool_result') {
        for (const r of m.toolResults ?? []) {
          if (!r.rejected) continue;
          count++;
          const use = ctx.toolUses.get(r.toolUseId);
          const name = use ? toolDisplayName(use.name) : 'unknown';
          bump(byTool, name);
          if (use?.bashBase) bump(commands, use.bashBase);
          lastRejected = use ? (use.bashBase ? `${name}: ${use.bashBase}` : name) : undefined;
        }
      } else if (m.kind === 'human_prompt' && m.source === 'rejection_feedback') {
        const p = promptByUuid.get(m.uuid);
        if (p) feedback.push({ p, what: lastRejected });
      }
    }
  }
  feedback.sort((a, b) => b.p.timestamp.getTime() - a.p.timestamp.getTime());
  return {
    count,
    byTool: topN(byTool, 8).map(({ key, count: c }) => ({ name: key, count: c })),
    topRejectedCommands: topN(commands, 8).map(({ key, count: c }) => ({ name: key, count: c })),
    receipts: feedback.slice(0, MAX_RECEIPTS).map(({ p, what }) =>
      ctx.receipt({ text: p.text, at: p.timestamp, label: p.project, metric: what ? `vetoed ${what}` : 'vetoed a tool call' }),
    ),
  };
}

// ------------------------------------------------------- abandoned projects
export const ABANDONED_DAYS = 60;

export function detectAbandonedProjects(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['abandonedProjects'] {
  const projects = new Map<string, { name: string; last: number; sessions: number; prompts: number }>();
  for (const s of ctx.sessions) {
    const p = projects.get(s.projectKey) ?? { name: s.project, last: 0, sessions: 0, prompts: 0 };
    p.last = Math.max(p.last, s.end.getTime());
    p.sessions++;
    p.prompts += s.prompts.length;
    projects.set(s.projectKey, p);
  }
  const ref = ctx.referenceDate.getTime();
  const abandoned = [...projects.values()]
    .map((p) => ({ ...p, daysSince: Math.floor((ref - p.last) / DAY) }))
    .filter((p) => p.daysSince >= ABANDONED_DAYS && (p.sessions >= 2 || p.prompts >= 5))
    .sort((a, b) => b.prompts - a.prompts || b.daysSince - a.daysSince || a.name.localeCompare(b.name))
    .slice(0, 5)
    .map((p) => ({ name: p.name, lastActive: localDate(new Date(p.last)), daysSince: p.daysSince, sessions: p.sessions, prompts: p.prompts }));
  const oneNightStands = [...projects.values()].filter((p) => p.sessions === 1 && p.prompts <= 3).length;
  return {
    thresholdDays: ABANDONED_DAYS,
    referenceDate: localDate(ctx.referenceDate),
    projects: abandoned,
    oneNightStands,
  };
}

// --------------------------------------------------------- context bankruptcy
export function detectContextBankruptcy(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['contextBankruptcy'] {
  let compactions = 0;
  let clears = 0;
  for (const s of ctx.sessions) {
    for (const m of s.messages) {
      if (m.kind === 'compaction') compactions++;
      else if (m.kind === 'slash_command') {
        if (m.slashCommand === '/compact') compactions++;
        else if (m.slashCommand === '/clear') clears++;
      }
    }
  }
  return { compactions, clears };
}

// -------------------------------------------------------------- rage retries
const STILL_BROKEN_RE = /\b(still|same) (broken|error|issue|problem|bug|failing|not working)|still (doesn'?t|does not|isn'?t) work/i;

export function detectRageRetries(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['rageRetries'] {
  let count = 0;
  let longestStreak = 0;
  let stillBroken = 0;
  const streaks: { first: HumanPrompt; last: HumanPrompt; n: number }[] = [];

  for (const p of ctx.prompts) if (STILL_BROKEN_RE.test(ctx.prose(p))) stillBroken++;

  for (const s of ctx.sessions) {
    const typed = s.prompts.filter((p) => p.source === 'typed');
    let streak: { first: HumanPrompt; last: HumanPrompt; n: number } | null = null;
    const close = () => {
      if (streak && streak.n >= 2) {
        streaks.push(streak);
        count += streak.n - 1;
        longestStreak = Math.max(longestStreak, streak.n);
      }
      streak = null;
    };
    for (let i = 1; i < typed.length; i++) {
      const a = typed[i - 1];
      const b = typed[i];
      const gap = b.timestamp.getTime() - a.timestamp.getTime();
      const isRetry =
        gap > 0 &&
        gap <= 10 * MIN &&
        a.normalized.length >= 8 &&
        !VAGUE.has(a.normalized) &&
        !ACK.has(a.normalized) &&
        (a.normalized === b.normalized || similarity(a.normalized, b.normalized, 200) >= 0.9);
      if (isRetry) {
        if (streak) {
          streak.last = b;
          streak.n++;
        } else {
          streak = { first: a, last: b, n: 2 };
        }
      } else {
        close();
      }
    }
    close();
  }
  streaks.sort((x, y) => y.n - x.n || y.last.timestamp.getTime() - x.last.timestamp.getTime());
  return {
    count,
    longestStreak,
    stillBroken,
    receipts: streaks.slice(0, MAX_RECEIPTS).map(({ first, last, n }) => {
      const mins = Math.max(1, Math.round((last.timestamp.getTime() - first.timestamp.getTime()) / MIN));
      return ctx.receipt({ text: last.text, at: last.timestamp, label: last.project, metric: `x${n} in ${mins} min` });
    }),
  };
}

// --------------------------------------------------------------- vague/yes-man
export function detectVague(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['vague'] {
  const counts = new Map<string, number>();
  let count = 0;
  let laziest: HumanPrompt | null = null;
  for (const p of ctx.prompts) {
    if (p.source !== 'typed') continue;
    if (VAGUE.has(p.normalized)) {
      count++;
      bump(counts, p.normalized);
    }
    if (p.words <= 5 && p.turn.outputTokens >= 5000 && (!laziest || p.turn.outputTokens > laziest.turn.outputTokens)) {
      laziest = p;
    }
  }
  return {
    count,
    // canonical phrases only — safe under --no-quotes
    top: topN(counts, 5).map(({ key, count: c }) => ({ text: key, count: c })),
    laziest: laziest
      ? ctx.receipt({
          text: laziest.text,
          at: laziest.timestamp,
          label: laziest.project,
          metric: `${laziest.words} ${laziest.words === 1 ? 'word' : 'words'} -> ${fmt(laziest.turn.outputTokens)} tokens, ${fmt(laziest.turn.toolCalls)} tool calls`,
        })
      : null,
  };
}

export function detectYesMan(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['yesMan'] {
  const counts = new Map<string, number>();
  let count = 0;
  for (const p of ctx.prompts) {
    if (p.source !== 'typed' || !ACK.has(p.normalized)) continue;
    count++;
    bump(counts, p.normalized);
  }
  return { count, top: topN(counts, 5).map(({ key, count: c }) => ({ text: key, count: c })) };
}
