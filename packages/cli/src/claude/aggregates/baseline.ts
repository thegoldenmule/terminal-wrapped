/**
 * Baseline (non-embarrassing) Claude stats.
 */
import type { ClaudeProject, ClaudeStats } from '../../analytics/models';
import type { ClaudeAnalysisContext } from '../context';
import { safeText } from '../context';
import { isVagueOrAck, bump, localDate, round, topN } from '../text';

export type BaselineStats = Pick<
  ClaudeStats,
  | 'totals'
  | 'tokens'
  | 'models'
  | 'topTools'
  | 'claudeTopShellCommands'
  | 'topProjects'
  | 'activityByDay'
  | 'activityByHour'
  | 'busiestDay'
  | 'peakHour'
  | 'longestSession'
  | 'lateNightSessions'
  | 'prompts'
>;

const WAR_AND_PEACE_TOKENS = 780_000;

/** claude-3-5-sonnet-20241022 -> "Sonnet 3.5"; claude-sonnet-4-5-20250929 -> "Sonnet 4.5" */
export function modelDisplayName(id: string): string {
  let s = id.replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/\[.*\]$/, '');
  const parts = s.split('-');
  const family = parts.filter((p) => /^[a-z]+$/i.test(p));
  const digits = parts.filter((p) => /^\d+$/.test(p));
  if (!family.length) return id;
  s = family.map((f) => f.charAt(0).toUpperCase() + f.slice(1)).join(' ');
  return digits.length ? `${s} ${digits.join('.')}` : s;
}

/** mcp__server__tool -> "server:tool" */
export function toolDisplayName(name: string): string {
  const m = /^mcp__(.+?)__(.+)$/.exec(name);
  return m ? `${m[1]}:${m[2]}` : name;
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export function computeBaseline(ctx: ClaudeAnalysisContext): BaselineStats {
  const { sessions, prompts } = ctx;

  // ---- tokens / models / tools (deduped by messageKey; includes subagents)
  const usageByKey = new Map<string, { input: number; output: number; cacheCreation: number; cacheRead: number; model?: string; project: string }>();
  const costByKey = new Map<string, number>();
  const toolCounts = new Map<string, number>();
  const bashCounts = new Map<string, number>();
  const subagentFiles = new Set<string>();
  let toolCalls = 0;
  let taskCalls = 0;

  for (const s of sessions) {
    for (const m of s.messages) {
      if (m.fromSubagentFile) subagentFiles.add(m.file);
      if (m.kind !== 'assistant' || !m.messageKey) continue;
      const key = m.messageKey;
      const cur = usageByKey.get(key) ?? { input: 0, output: 0, cacheCreation: 0, cacheRead: 0, project: s.project };
      if (m.usage) {
        cur.input = Math.max(cur.input, m.usage.input);
        cur.output = Math.max(cur.output, m.usage.output);
        cur.cacheCreation = Math.max(cur.cacheCreation, m.usage.cacheCreation);
        cur.cacheRead = Math.max(cur.cacheRead, m.usage.cacheRead);
      }
      if (m.model && !cur.model) cur.model = m.model;
      usageByKey.set(key, cur);
      if (m.costUsd !== undefined) costByKey.set(key, Math.max(costByKey.get(key) ?? 0, m.costUsd));
      for (const t of m.toolUses ?? []) {
        toolCalls++;
        bump(toolCounts, toolDisplayName(t.name));
        if (t.bashBase) bump(bashCounts, t.bashBase);
        if (!m.isSidechain && (t.name === 'Task' || t.name === 'Agent')) taskCalls++;
      }
    }
  }

  const tokens = { input: 0, output: 0, cacheCreation: 0, cacheRead: 0 };
  const modelMsgs = new Map<string, number>();
  const modelOut = new Map<string, number>();
  const projectTokens = new Map<string, number>();
  for (const u of usageByKey.values()) {
    tokens.input += u.input;
    tokens.output += u.output;
    tokens.cacheCreation += u.cacheCreation;
    tokens.cacheRead += u.cacheRead;
    bump(projectTokens, u.project, u.input + u.output + u.cacheCreation + u.cacheRead);
    if (u.model) {
      bump(modelMsgs, u.model);
      bump(modelOut, u.model, u.output);
    }
  }
  const total = tokens.input + tokens.output + tokens.cacheCreation + tokens.cacheRead;
  const modelTotal = [...modelMsgs.values()].reduce((a, b) => a + b, 0);
  const models = topN(modelMsgs, 20).map(({ key, count }) => ({
    id: key,
    name: modelDisplayName(key),
    messages: count,
    outputTokens: modelOut.get(key) ?? 0,
    share: modelTotal ? round(count / modelTotal, 3) : 0,
  }));

  // ---- activity
  const dayCounts = new Map<string, number>();
  const hourCounts = new Array<number>(24).fill(0);
  for (const p of prompts) {
    bump(dayCounts, localDate(p.timestamp));
    hourCounts[p.timestamp.getHours()]++;
  }
  const activityByDay = [...dayCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, count]) => ({ date, count }));
  const activityByHour = hourCounts.map((count, hour) => ({ hour, count }));
  let busiestDay: BaselineStats['busiestDay'] = null;
  for (const d of activityByDay) if (!busiestDay || d.count > busiestDay.prompts) busiestDay = { date: d.date, prompts: d.count };
  let peakHour: number | null = null;
  hourCounts.forEach((c, h) => {
    if (c > 0 && (peakHour === null || c > hourCounts[peakHour])) peakHour = h;
  });

  // ---- projects
  const projMap = new Map<string, ClaudeProject & { firstTs: number; lastTs: number }>();
  for (const s of sessions) {
    const p = projMap.get(s.project) ?? {
      name: s.project, sessions: 0, prompts: 0, tokens: 0, firstActive: '', lastActive: '',
      firstTs: Infinity, lastTs: -Infinity,
    };
    p.sessions++;
    p.prompts += s.prompts.length;
    p.firstTs = Math.min(p.firstTs, s.start.getTime());
    p.lastTs = Math.max(p.lastTs, s.end.getTime());
    projMap.set(s.project, p);
  }
  const topProjects: ClaudeProject[] = [...projMap.values()]
    .sort((a, b) => b.prompts - a.prompts || b.sessions - a.sessions || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((p) => ({
      name: p.name,
      sessions: p.sessions,
      prompts: p.prompts,
      tokens: projectTokens.get(p.name) ?? 0,
      firstActive: localDate(new Date(p.firstTs)),
      lastActive: localDate(new Date(p.lastTs)),
    }));

  // ---- sessions
  let longestSession: BaselineStats['longestSession'] = null;
  let best: (typeof sessions)[number] | null = null;
  for (const s of sessions) if (!best || s.activeMinutes > best.activeMinutes) best = s;
  if (best && best.activeMinutes > 0) {
    longestSession = {
      project: best.project,
      start: best.start.toISOString(),
      activeMinutes: best.activeMinutes,
      wallMinutes: Math.round((best.end.getTime() - best.start.getTime()) / 60000),
      prompts: best.prompts.length,
      toolCalls: best.messages.reduce((n, m) => n + (m.kind === 'assistant' && !m.isSidechain ? m.toolUses?.length ?? 0 : 0), 0),
    };
  }
  const lateNightSessions = sessions.filter((s) => s.prompts.some((p) => p.timestamp.getHours() < 5)).length;

  // ---- prompts
  const typed = prompts.filter((p) => p.source === 'typed');
  const chars = typed.map((p) => p.chars);
  const totalWords = prompts.reduce((n, p) => n + p.words, 0);
  const shortCounts = new Map<string, number>();
  const repeatCounts = new Map<string, number>();
  for (const p of typed) {
    if (!p.normalized) continue;
    if (p.words <= 3) bump(shortCounts, p.normalized);
    if (p.words >= 2 && !isVagueOrAck(p.normalized)) bump(repeatCounts, p.normalized);
  }
  const allowText = (t: string) => ctx.quotes || isVagueOrAck(t);
  const shortest = topN(shortCounts, 50)
    .filter(({ key }) => allowText(key))
    .map(({ key, count }) => ({ text: ctx.quotes ? safeText(key, 60) ?? '' : key, count }))
    .filter((x) => x.text)
    .slice(0, 5);
  let mostRepeated: BaselineStats['prompts']['mostRepeated'] = null;
  const rep = topN(repeatCounts, 1)[0];
  if (rep && rep.count >= 3 && allowText(rep.key)) {
    const text = ctx.quotes ? safeText(rep.key) : rep.key;
    if (text) mostRepeated = { text, count: rep.count };
  }

  const slash = new Map<string, number>();
  let bashModeCommands = 0;
  for (const s of sessions) {
    for (const m of s.messages) {
      if (m.kind === 'slash_command' && m.slashCommand) bump(slash, m.slashCommand);
      if (m.kind === 'bash_input') bashModeCommands++;
    }
  }

  const activeDays = new Set(prompts.map((p) => localDate(p.timestamp))).size;
  const activeMinutes = sessions.reduce((n, s) => n + s.activeMinutes, 0);

  return {
    totals: {
      sessions: sessions.length,
      prompts: prompts.length,
      words: totalWords,
      projects: projMap.size,
      activeDays,
      activeHours: round(activeMinutes / 60, 1),
      toolCalls,
      subagentRuns: Math.max(subagentFiles.size, taskCalls),
      assistantMessages: usageByKey.size,
    },
    tokens: {
      ...tokens,
      total,
      warAndPeace: round(total / WAR_AND_PEACE_TOKENS, 1),
      ...(costByKey.size ? { reportedCostUsd: round([...costByKey.values()].reduce((a, b) => a + b, 0), 2) } : {}),
    },
    models,
    topTools: topN(toolCounts, 10).map(({ key, count }) => ({ name: key, count })),
    claudeTopShellCommands: topN(bashCounts, 10).map(({ key, count }) => ({ name: key, count })),
    topProjects,
    activityByDay,
    activityByHour,
    busiestDay,
    peakHour,
    longestSession,
    lateNightSessions,
    prompts: {
      avgChars: chars.length ? Math.round(chars.reduce((a, b) => a + b, 0) / chars.length) : 0,
      medianChars: median(chars),
      avgWords: typed.length ? round(typed.reduce((n, p) => n + p.words, 0) / typed.length, 1) : 0,
      longestChars: chars.reduce((a, b) => Math.max(a, b), 0),
      shortest,
      mostRepeated,
      slashCommands: topN(slash, 8).map(({ key, count }) => ({ name: key, count })),
      imagesPasted: prompts.filter((p) => p.hasImage).length,
      bashModeCommands,
      wallsOfText: typed.filter((p) => p.chars > 1500).length,
    },
  };
}
