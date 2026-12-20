/**
 * Text detectors over your own words: commit-crimes, fix-spiral, typos, temper, concessions,
 * ai-coauthor, late-night. Commit-based detectors fall back to shell `git commit -m` messages
 * when GitHub commits are unavailable.
 */
import type { Receipt } from '../../analytics/models';
import { classifyCommitMessage, findTypos, isConcession, stripTrailers, temperScore, TYPOS, type CommitCrime } from '../../analytics/text';
import { inRange } from '../range';
import type { DetectorContext, GhRepoRef, ShameDraft, GitHubDataset } from '../types';
import { bump, fmt, fmtClock, fmtDuration, pct, plural, shortSha, subjectOf, topN } from '../util';
import { isAiCommit } from './ai';
import { basisOf, makeItem, metricIf, onFile, tier, type CoverageList } from './common';
import { chargeTitle } from './shareCopy';

// ----------------------------------------------------------------------------
// Message sources
// ----------------------------------------------------------------------------

export interface MsgItem {
  /** full message with trailers stripped */
  text: string;
  subject: string;
  at?: string;
  repo?: GhRepoRef;
  sha?: string;
  url?: string;
  source: 'github' | 'shell';
  localHour?: number;
}

function safeStrip(message: string): string {
  try {
    return stripTrailers(message);
  } catch {
    return message;
  }
}

/** GitHub commits in range, or (when commits are unavailable) shell `git commit -m` messages. */
export function commitMessages(ds: GitHubDataset, ctx: DetectorContext): MsgItem[] {
  if (ds.commits) {
    return ds.commits
      .filter((c) => inRange(c.authoredAt, ctx))
      .map((c) => {
        const text = safeStrip(c.message).trim();
        return { text, subject: subjectOf(text || c.message), at: c.authoredAt, repo: c.repo, sha: c.sha, url: c.url, source: 'github' as const, localHour: c.localHour };
      });
  }
  return (ds.shell?.commitMessages ?? []).map((m) => ({
    text: m.message,
    subject: subjectOf(m.message),
    at: m.at,
    source: 'shell' as const,
  }));
}

/** Basis for commit-message detectors: GitHub commits use commit coverage; the shell fallback is exact. */
function commitBasis(ds: GitHubDataset) {
  return ds.commits ? basisOf(ds, ['commits']) : basisOf(ds, []);
}

/** Basis for detectors over everything you wrote: every list that contributed. */
function textBasis(ds: GitHubDataset, opts: { titles: boolean }) {
  const lists: CoverageList[] = [];
  if (ds.commits) lists.push('commits');
  if (ds.comments) lists.push('comments');
  if (ds.reviewedPrs) lists.push('reviews');
  if (opts.titles && ds.authoredPrs) lists.push('prs');
  return basisOf(ds, lists);
}

export function msgReceipt(ctx: DetectorContext, m: MsgItem, metric?: string, quote?: string): Receipt {
  if (m.source === 'shell') return ctx.receipt({ label: 'shell history', source: 'shell', title: m.subject, at: m.at, metric, quote });
  return ctx.receipt({ repo: m.repo, suffix: m.sha ? `@${shortSha(m.sha)}` : '', title: m.subject, url: m.url, at: m.at, metric, quote });
}

interface TextItem {
  text: string;
  at?: string;
  receipt: (metric?: string, quote?: string) => Receipt;
  kind: 'commit' | 'comment' | 'review' | 'title';
  /** commit subject (for typo irony) */
  subject?: string;
}

/** Every piece of free text you wrote that we have. */
function myTexts(ds: GitHubDataset, ctx: DetectorContext, opts: { titles: boolean }): TextItem[] {
  const out: TextItem[] = [];
  for (const m of commitMessages(ds, ctx)) {
    out.push({ text: m.text, at: m.at, kind: 'commit', subject: m.subject, receipt: (metric, quote) => msgReceipt(ctx, m, metric, quote) });
  }
  for (const c of ds.comments ?? []) {
    if (!inRange(c.createdAt, ctx)) continue;
    out.push({
      text: c.body,
      at: c.createdAt,
      kind: 'comment',
      receipt: (metric, quote) => ctx.receipt({ repo: c.repo, suffix: `#${c.number}`, title: c.title, url: c.url, at: c.createdAt, metric, quote }),
    });
  }
  const me = ctx.login.toLowerCase();
  for (const pr of ds.reviewedPrs ?? []) {
    for (const r of pr.reviews) {
      if (r.author.toLowerCase() !== me || !inRange(r.submittedAt, ctx)) continue;
      const mk = (body: string, at: string, url?: string) =>
        out.push({
          text: body,
          at,
          kind: 'review',
          receipt: (metric, quote) => ctx.receipt({ repo: pr.repo, suffix: `#${pr.number}`, title: pr.title, url: url ?? pr.url, at, metric, quote }),
        });
      if (r.body && r.body.trim()) mk(r.body, r.submittedAt, r.url);
      for (const c of r.comments ?? []) if (c.body.trim()) mk(c.body, c.createdAt || r.submittedAt, c.url);
    }
  }
  if (opts.titles) {
    for (const pr of ds.authoredPrs ?? []) {
      if (!inRange(pr.createdAt, ctx)) continue;
      out.push({
        text: pr.title,
        at: pr.createdAt,
        kind: 'title',
        receipt: (metric) => ctx.receipt({ repo: pr.repo, suffix: `#${pr.number}`, title: pr.title, url: pr.url, at: pr.createdAt, metric }),
      });
    }
    for (const i of ds.issues ?? []) {
      if (!inRange(i.createdAt, ctx)) continue;
      out.push({
        text: i.title,
        at: i.createdAt,
        kind: 'title',
        receipt: (metric) => ctx.receipt({ repo: i.repo, suffix: `#${i.number}`, title: i.title, url: i.url, at: i.createdAt, metric }),
      });
    }
  }
  return out;
}

// ----------------------------------------------------------------------------
// commit-crimes
// ----------------------------------------------------------------------------

const CRIME_RANK: CommitCrime[] = ['profane', 'desperate', 'oops', 'shouting', 'stutter', 'lazy'];

export function commitCrimes(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const msgs = commitMessages(ds, ctx);
  const hits: { m: MsgItem; crimes: CommitCrime[]; rank: number }[] = [];
  const lazyCounts = new Map<string, number>();
  for (const m of msgs) {
    let crimes: CommitCrime[] = [];
    try {
      crimes = classifyCommitMessage(m.subject);
    } catch {
      crimes = [];
    }
    if (!crimes.length) continue;
    const rank = Math.min(...crimes.map((c) => CRIME_RANK.indexOf(c)).filter((i) => i >= 0), CRIME_RANK.length);
    hits.push({ m, crimes, rank });
    if (crimes.includes('lazy')) bump(lazyCounts, m.subject.toLowerCase().trim());
  }
  if (hits.length < 2) return null;
  hits.sort((a, b) => a.rank - b.rank || (b.m.at ?? '').localeCompare(a.m.at ?? ''));
  const share = msgs.length ? hits.length / msgs.length : 0;
  const top = topN(lazyCounts, 1)[0];
  const profane = hits.filter((h) => h.crimes.includes('profane')).length;
  const byCrime = new Map<CommitCrime, number>();
  for (const h of hits) for (const c of h.crimes) bump(byCrime, c);
  const rate = pct(hits.length, msgs.length);
  let summary = `**${fmt(hits.length)}** commit messages are crimes against future you.`;
  if (rate > 0) summary += ` That is **${rate}%** of the ones on file.`;
  if (top && top[1] >= 2) summary += ` The most repeated one appears **${fmt(top[1])}** times.`;
  if (profane) summary += ` **${fmt(profane)}** ${profane === 1 ? 'contains' : 'contain'} language we had to bleep.`;
  return makeItem({
    id: 'commit-crimes',
    title: chargeTitle['commit-crimes'],
    stat: plural(hits.length, 'crime'),
    summary,
    count: hits.length,
    severity: Math.max(tier(share, 0.15, 0.3), profane ? 2 : 1),
    metric: metricIf('crime rate', rate, '%'),
    ...commitBasis(ds),
    receipts: hits.map((h) => msgReceipt(ctx, h.m, h.crimes.join(' · '))),
    facts: { n: hits.length, topCrimeCount: top?.[1] ?? 0 },
  });
}

// ----------------------------------------------------------------------------
// fix-spiral
// ----------------------------------------------------------------------------

const FIX_RE = /\b(fix(es|ed)?|typo|oops|again|revert|try)\b/i;
const FIX_TYPO_RE = /\bfix(e[ds])?\b[^\n]{0,20}?\btypos?\b/i;

export function fixSpiral(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const msgs = commitMessages(ds, ctx);
  const groups = new Map<string, MsgItem[]>();
  for (const m of msgs) {
    const key = m.repo?.name ?? 'shell';
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  let best: MsgItem[] = [];
  let spirals = 0;
  for (const list of groups.values()) {
    const timed = list.every((m) => m.at);
    const sorted = timed ? [...list].sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!)) : list;
    let run: MsgItem[] = [];
    const close = () => {
      if (run.length >= 3) {
        spirals++;
        if (run.length > best.length) best = run;
      }
      run = [];
    };
    for (const m of sorted) {
      if (!FIX_RE.test(m.subject)) {
        close();
        continue;
      }
      const prev = run[run.length - 1];
      if (prev && timed && Date.parse(m.at!) - Date.parse(prev.at!) > 60 * 60_000) close();
      run.push(m);
    }
    close();
  }
  const fixTypos = msgs.filter((m) => FIX_TYPO_RE.test(m.subject)).length;
  if (best.length < 3) return null;
  const timed = best.every((m) => m.at);
  const mins = timed ? (Date.parse(best[best.length - 1].at!) - Date.parse(best[0].at!)) / 60_000 : 0;
  const span = timed ? ` in **${fmtDuration(mins * 60)}**` : '';
  return makeItem({
    id: 'fix-spiral',
    title: chargeTitle['fix-spiral'],
    stat: timed ? `${best.length} fixes in ${fmtDuration(mins * 60)}` : `${best.length} fixes in a row`,
    summary:
      `**${best.length}** fix commits in a row${span}, in one repo. It worked eventually. Probably.` +
      (spirals > 1 ? ` That was one of **${fmt(spirals)}** spirals.` : '') +
      (fixTypos ? ` Separately, **${fmt(fixTypos)}** ${fixTypos === 1 ? 'commit says' : 'commits say'} a typo was fixed.` : ''),
    count: best.length,
    severity: tier(best.length, 5, 7),
    ...commitBasis(ds),
    metric: { label: 'longest spiral', value: best.length, unit: 'commits' },
    receipts: [...best].reverse().map((m) => msgReceipt(ctx, m, timed ? `${best.length} fixes in ${fmtDuration(mins * 60)}` : `${best.length} fixes in a row`)),
    facts: { k: best.length, mins: Math.round(mins), spirals, fixTypos },
  });
}

// ----------------------------------------------------------------------------
// typos
// ----------------------------------------------------------------------------

export function typos(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const counts = new Map<string, number>();
  const fixes = new Map<string, string>();
  const examples: { typo: string; item: TextItem }[] = [];
  let irony = 0;
  let total = 0;
  for (const item of myTexts(ds, ctx, { titles: true })) {
    let hits: { typo: string; fix: string }[] = [];
    try {
      // guard against inherited keys ("constructor") leaking out of a plain-object typo map
      hits = findTypos(item.text).filter(
        (h) => typeof h.fix === 'string' && Object.prototype.hasOwnProperty.call(TYPOS, h.typo.toLowerCase()),
      );
    } catch {
      hits = [];
    }
    if (!hits.length) continue;
    if (item.kind === 'commit' && item.subject && FIX_TYPO_RE.test(item.subject)) irony++;
    for (const h of hits) {
      const t = h.typo.toLowerCase();
      bump(counts, t);
      fixes.set(t, h.fix);
      total++;
      if (!examples.some((e) => e.typo === t)) examples.push({ typo: t, item });
    }
  }
  if (total < 2) return null;
  const top = topN(counts, 3);
  examples.sort((a, b) => (counts.get(b.typo) ?? 0) - (counts.get(a.typo) ?? 0));
  const list = top.map(([t, n]) => `**${t}** ×${fmt(n)}`).join(', ');
  const [t0] = top[0];
  return makeItem({
    id: 'typos',
    title: chargeTitle['typos'],
    stat: plural(total, 'typo'),
    summary:
      `**${fmt(total)}** typos across **${fmt(counts.size)}** different words: ${list}. It's "${fixes.get(t0)}". Just so you know.` +
      (irony ? ` **${fmt(irony)}** of them ${irony === 1 ? 'was' : 'were'} inside a "fix typo" commit.` : ''),
    count: total,
    severity: Math.min(3, tier(total, 8, 20) + (irony ? 1 : 0)),
    ...textBasis(ds, { titles: true }),
    metric: { label: 'unique typos', value: counts.size },
    receipts: examples.map((e) => e.item.receipt(`"${e.typo}" → "${fixes.get(e.typo)}"`, e.item.kind === 'commit' || e.item.kind === 'title' ? undefined : e.item.text)),
    facts: { typo: t0, n: counts.get(t0) ?? 0, fix: fixes.get(t0) ?? '', total, irony },
  });
}

// ----------------------------------------------------------------------------
// temper
// ----------------------------------------------------------------------------

export function temper(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits: { item: TextItem; score: number; reasons: string[] }[] = [];
  for (const item of myTexts(ds, ctx, { titles: false })) {
    let r: { score: number; reasons: string[] };
    try {
      r = temperScore(item.text);
    } catch {
      continue;
    }
    if (r.score >= 3) hits.push({ item, score: r.score, reasons: r.reasons });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.score - a.score);
  const where = new Set(hits.map((h) => h.item.kind));
  const places = [where.has('comment') || where.has('review') ? 'comments' : '', where.has('commit') ? 'commit messages' : ''].filter(Boolean).join(' and ');
  return makeItem({
    id: 'temper',
    title: chargeTitle['temper'],
    stat: plural(hits.length, 'meltdown'),
    summary: `**${fmt(hits.length)}** ${places || 'messages'} where the caps lock, the exclamation marks and the swearing came out. The worst has been bleeped.`,
    count: hits.length,
    severity: tier(hits.length, 3, 10),
    ...textBasis(ds, { titles: false }),
    metric: { label: 'hottest take', value: hits[0].score, unit: 'heat' },
    receipts: hits.map((h) => h.item.receipt(h.reasons.join(' · ') || `heat ${h.score}`, h.item.text)),
    facts: { n: hits.length },
  });
}

// ----------------------------------------------------------------------------
// concessions
// ----------------------------------------------------------------------------

export function concessions(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = myTexts(ds, ctx, { titles: false }).filter((t) => {
    if (t.kind !== 'comment') return false;
    try {
      return isConcession(t.text);
    } catch {
      return false;
    }
  });
  if (!hits.length) return null;
  hits.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return makeItem({
    id: 'concessions',
    title: chargeTitle['concessions'],
    stat: plural(hits.length, 'concession'),
    summary: `"Good catch", "you're right" or "my bad", in writing, **${hits.length === 1 ? 'once' : `${fmt(hits.length)} times`}**. Humility, at scale.`,
    count: hits.length,
    severity: hits.length >= 10 ? 2 : 1,
    ...basisOf(ds, ['comments']),
    receipts: hits.map((h) => h.receipt('conceded', h.text)),
    facts: { n: hits.length },
  });
}

// ----------------------------------------------------------------------------
// ai-coauthor
// ----------------------------------------------------------------------------

/** Shell launches line, only when claude was launched 20+ times and an editor was launched at all. */
function launchesLine(ds: GitHubDataset): string {
  const l = ds.shell?.launches;
  if (!l || l.claude < 20 || !l.editor || l.editor.count < 1) return '';
  const times = (n: number) => (n === 1 ? 'once' : `${fmt(n)} times`);
  return ` Your shell history has **claude** ${times(l.claude)} and **${l.editor.name}** ${times(l.editor.count)}.`;
}

/**
 * Exact when commit search counted the AI's name over every commit; otherwise co-author trailers in
 * the commits read. count = the percentage, so volume cannot swamp the ranking.
 */
export function aiCoauthor(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const total = ds.coverage?.commits?.total ?? ds.contributions?.commits ?? null;
  const words = ds.commitWords;
  if (words && total && total > 0) {
    const claude = words.claude ?? 0;
    const copilot = words.copilot ?? 0;
    const [name, n] = copilot > claude ? ['Copilot', copilot] : ['Claude', claude];
    const share = n / total;
    if (n >= 5 && n <= total && share >= 0.1) {
      const p = pct(n, total);
      const receipts = (ds.commits ?? [])
        .filter((c) => inRange(c.authoredAt, ctx) && new RegExp(`\\b${name}\\b`, 'i').test(c.message))
        .sort((a, b) => b.authoredAt.localeCompare(a.authoredAt))
        .map((c) => msgReceipt(ctx, toMsg(c), `mentions ${name}`));
      return makeItem({
        id: 'ai-coauthor',
        title: chargeTitle['ai-coauthor'],
        stat: `${p}% mention ${name}`,
        summary: `**${fmt(n)}** of your **${fmt(total)}** commits mention **${name}**. Generous billing for a colleague who skips standup.` + launchesLine(ds),
        count: p,
        severity: tier(share, 0.25, 0.5),
        metric: { label: `mention ${name}`, value: p, unit: '%' },
        receipts,
        basis: 'exact',
        facts: { pct: p, n, total },
      });
    }
  }
  const commits = (ds.commits ?? []).filter((c) => inRange(c.authoredAt, ctx));
  if (commits.length < 5) return null;
  const names = new Map<string, number>();
  const ai = commits.filter((c) => {
    const r = isAiCommit(c.message);
    for (const nm of new Set(r.names)) bump(names, nm);
    return r.ai;
  });
  const share = ai.length / commits.length;
  if (share < 0.1) return null;
  const p = pct(ai.length, commits.length);
  const [topName] = topN(names, 1)[0] ?? ['AI'];
  return makeItem({
    id: 'ai-coauthor',
    title: chargeTitle['ai-coauthor'],
    stat: `${p}% AI co-authored`,
    summary: `**${fmt(ai.length)}** of the **${fmt(commits.length)}** commits on file list an AI co-author, mostly **${topName}**. Generous billing for a colleague who skips standup.` + launchesLine(ds),
    count: p,
    severity: tier(share, 0.25, 0.5),
    metric: { label: 'AI co-authored', value: p, unit: '%' },
    receipts: ai.map((c) => msgReceipt(ctx, toMsg(c), `co-authored by ${isAiCommit(c.message).names[0] ?? 'AI'}`)),
    ...basisOf(ds, ['commits']),
    facts: { pct: p, top: topName, n: ai.length },
  });
}

function toMsg(c: NonNullable<GitHubDataset['commits']>[number]): MsgItem {
  return { text: c.message, subject: subjectOf(safeStrip(c.message)), at: c.authoredAt, repo: c.repo, sha: c.sha, url: c.url, source: 'github' };
}

// ----------------------------------------------------------------------------
// late-night
// ----------------------------------------------------------------------------

export function lateNight(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const msgs = commitMessages(ds, ctx).filter((m) => m.source === 'github');
  if (!msgs.length) return null;
  const minuteOf = (iso?: string) => {
    const m = /T\d{2}:(\d{2})/.exec(iso ?? '');
    return m ? Number(m[1]) : 0;
  };
  const late = msgs.filter((m) => m.localHour !== undefined && m.localHour >= 0 && m.localHour <= 4);
  const share = late.length / msgs.length;
  if (!(share >= 0.05 && late.length >= 2) && late.length < 20) return null;
  late.sort((a, b) => b.localHour! * 60 + minuteOf(b.at) - (a.localHour! * 60 + minuteOf(a.at)));
  const latest = late[0];
  const time = fmtClock(latest.localHour!, minuteOf(latest.at));
  const p = pct(late.length, msgs.length);
  const b = basisOf(ds, ['commits']);
  return makeItem({
    id: 'late-night',
    title: chargeTitle['late-night'],
    stat: plural(late.length, 'late-night commit'),
    summary: `**${fmt(late.length)}** commits between midnight and 5 AM, by the commit's own clock${p > 0 ? ` (**${p}%** of the ones on file)` : ''}. Latest${onFile(b)}: **${time}**. Everything's fine. Go to bed.`,
    count: late.length,
    severity: tier(share, 0.1, 0.2),
    metric: metricIf('after midnight', p, '%'),
    ...b,
    receipts: late.map((m) => msgReceipt(ctx, m, fmtClock(m.localHour!, minuteOf(m.at)))),
    facts: { n: late.length, time },
  });
}
