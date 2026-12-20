/**
 * Emotional detectors: temper, self-corrections, politeness, late night.
 */
import type { ClaudeEmbarrassing, Receipt } from '../../analytics/models';
import { censorWord, isSelfCorrection, isYouWereRight, temperScore } from '../../analytics/text';
import type { ClaudeAnalysisContext } from '../context';
import { MAX_RECEIPTS } from '../context';
import type { HumanPrompt } from '../models';
import { bump, localClock, localDate, round, topN } from '../text';

export const HEATED_THRESHOLD = 2;

// ------------------------------------------------------------------ temper
export function detectTemper(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['temper'] {
  let heatedPrompts = 0;
  let profanity = 0;
  let capsLockPrompts = 0;
  const swears = new Map<string, number>();
  const heatedByDay = new Map<string, number>();
  const heated: { p: HumanPrompt; score: number }[] = [];

  for (const p of ctx.prompts) {
    const t = temperScore(ctx.prose(p));
    profanity += t.swears.length;
    for (const w of t.swears) bump(swears, censorWord(w.toLowerCase()));
    if (t.isCaps) capsLockPrompts++;
    if (t.score >= HEATED_THRESHOLD) {
      heatedPrompts++;
      bump(heatedByDay, localDate(p.timestamp));
      heated.push({ p, score: t.score });
    }
  }

  heated.sort((a, b) => b.score - a.score || b.p.timestamp.getTime() - a.p.timestamp.getTime());
  const receipts: Receipt[] = heated.slice(0, MAX_RECEIPTS).map(({ p, score }) =>
    ctx.receipt({ text: p.text, at: p.timestamp, label: p.project, metric: `heat ${score}` }),
  );
  const wd = topN(heatedByDay, 1)[0];
  return {
    heatedPrompts,
    profanity,
    capsLockPrompts,
    topSwears: topN(swears, 5).map(({ key, count }) => ({ word: key, count })),
    worstDay: wd ? { date: wd.key, count: wd.count } : null,
    angriest: receipts[0] ?? null,
    receipts,
  };
}

// --------------------------------------------------------- self corrections
export function detectSelfCorrections(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['selfCorrections'] {
  let count = 0;
  let youWereRight = 0;
  const hits: HumanPrompt[] = [];
  for (const p of ctx.prompts) {
    const text = ctx.prose(p);
    const corr = isSelfCorrection(text);
    const right = isYouWereRight(text);
    if (corr) count++;
    if (right) youWereRight++;
    if (corr || right) hits.push(p);
  }
  // punchiest first: short admissions read best, newest breaks ties
  hits.sort((a, b) => a.chars - b.chars || b.timestamp.getTime() - a.timestamp.getTime());
  return {
    count,
    youWereRight,
    receipts: hits.slice(0, MAX_RECEIPTS).map((p) => ctx.receipt({ text: p.text, at: p.timestamp, label: p.project })),
  };
}

// --------------------------------------------------------------- politeness
const PLEASE_RE = /\b(please|pls|plz)\b/i;
const THANKS_RE = /\b(thanks|thank you|thx|ty|cheers|appreciate it)\b/i;
const SORRY_RE = /^sorry\b|\bsorry,? claude\b/i;

export function politenessVerdict(rate: number): string {
  if (rate >= 0.25) return 'Robot Whisperer';
  if (rate >= 0.08) return 'Courteous';
  if (rate >= 0.02) return 'Transactional';
  return 'First Against the Wall When the Robots Rise';
}

export function detectPoliteness(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['politeness'] {
  let please = 0;
  let thanks = 0;
  let sorryToClaude = 0;
  let politePrompts = 0;
  for (const p of ctx.prompts) {
    const text = ctx.prose(p).trim();
    const a = PLEASE_RE.test(text);
    const b = THANKS_RE.test(text);
    const c = SORRY_RE.test(text);
    if (a) please++;
    if (b) thanks++;
    if (c) sorryToClaude++;
    if (a || b || c) politePrompts++;
  }
  const rate = ctx.prompts.length ? round(politePrompts / ctx.prompts.length, 3) : 0;
  return { please, thanks, sorryToClaude, politePrompts, rate, verdict: politenessVerdict(rate) };
}

// --------------------------------------------------------------- late night
export function detectLateNight(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['lateNight'] {
  const late = ctx.prompts.filter((p) => {
    const h = p.timestamp.getHours();
    return h >= 2 && h <= 4;
  });
  const sessions = new Set(late.map((p) => p.sessionId)).size;
  let latest: HumanPrompt | null = null;
  const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();
  for (const p of late) if (!latest || minuteOfDay(p.timestamp) > minuteOfDay(latest.timestamp)) latest = p;
  return {
    prompts: late.length,
    sessions,
    // no quote: the time is the receipt
    latest: latest ? ctx.receipt({ at: latest.timestamp, label: latest.project, metric: localClock(latest.timestamp) }) : null,
  };
}
