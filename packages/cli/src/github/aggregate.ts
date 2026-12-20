/**
 * Baseline (non-embarrassing) GitHub stats. Prefers exact numbers from contributions/counts,
 * falls back to counting sampled lists.
 */
import type { GitHubStats, Receipt } from '../analytics/models';
import { isAiCoauthor, parseCoAuthors, stripTrailers } from '../analytics/text';
import { inRange } from './range';
import type { DetectorContext, GitHubDataset } from './types';
import {
  bump,
  daysBetween,
  fmt,
  fmtDuration,
  HOUR_MS,
  linesOf,
  localDate,
  median,
  ms,
  myReviews,
  ownDate,
  reviewAnchor,
  round1,
  shortSha,
  subjectOf,
  topN,
} from './util';

type Agg = Omit<GitHubStats, 'meta' | 'shame' | 'shell' | 'highlights'>;

const STOPWORDS = new Set(
  'the a an and or of to in on for with from by at as is are be was it this that into onto up out add adds added use using via fix fixes fixed update updates updated make makes made more some new not no when then also all any per vs'.split(
    ' ',
  ),
);

export function isAiCommit(message: string): { ai: boolean; names: string[] } {
  let names: string[] = [];
  try {
    names = parseCoAuthors(message)
      .filter((c) => isAiCoauthor(c))
      .map((c) => c.name.replace(/\s+\d+(\.\d+)*$/, '').trim() || c.email);
  } catch {
    names = [];
  }
  const generated = /🤖 Generated with/i.test(message);
  if (!names.length && generated) {
    const m = /Generated with \[?([A-Za-z][\w .-]{1,30}?)\]?(\(|\s*$|\n)/.exec(message);
    names = [m ? m[1].trim() : 'AI'];
  }
  return { ai: names.length > 0, names };
}

export function aggregate(ds: GitHubDataset, ctx: DetectorContext): Agg {
  const range = { from: ctx.from, to: ctx.to };
  const login = ctx.login;
  const authored = (ds.authoredPrs ?? []).filter((p) => inRange(p.createdAt, range));
  const merged = authored.filter((p) => p.state === 'MERGED' && p.mergedAt);
  const myRevs = (ds.reviewedPrs ?? []).flatMap((pr) => myReviews(pr, login).filter((r) => inRange(r.submittedAt, range)).map((r) => ({ pr, r })));
  const commits = (ds.commits ?? []).filter((c) => inRange(c.authoredAt, range));
  const comments = (ds.comments ?? []).filter((c) => inRange(c.createdAt, range));

  // ---------------- totals ----------------
  const c = ds.contributions;
  const n = ds.counts;
  const linesAdded = merged.reduce((s, p) => s + (p.additions ?? 0), 0);
  const linesDeleted = merged.reduce((s, p) => s + (p.deletions ?? 0), 0);
  const prsMergedList = authored.filter((p) => p.state === 'MERGED').length;
  const prsClosedList = authored.filter((p) => p.state === 'CLOSED').length;
  const reviewedPrCount = new Set(myRevs.map((x) => x.pr.url)).size;

  // ---------------- activity ----------------
  const dayCounts = new Map<string, number>();
  let byDay: { date: string; count: number }[];
  if (c && c.calendar.length) {
    const fromD = localDate(ctx.from);
    const toD = localDate(ctx.to);
    byDay = c.calendar.filter((d) => d.date >= fromD && d.date <= toD).map((d) => ({ date: d.date, count: d.count }));
  } else {
    for (const cm of commits) bump(dayCounts, ownDate(cm.authoredAt));
    for (const p of authored) bump(dayCounts, localDate(p.createdAt));
    for (const { r } of myRevs) bump(dayCounts, localDate(r.submittedAt));
    for (const i of ds.issues ?? []) if (inRange(i.createdAt, range)) bump(dayCounts, localDate(i.createdAt));
    for (const cm of comments) bump(dayCounts, localDate(cm.createdAt));
    byDay = [...dayCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, count]) => ({ date, count }));
  }
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  for (const cm of commits) {
    hours[cm.localHour]++;
    weekdays[cm.localWeekday]++;
  }
  const addLocal = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    hours[d.getHours()]++;
    weekdays[d.getDay()]++;
  };
  for (const p of authored) addLocal(p.createdAt);
  for (const { r } of myRevs) addLocal(r.submittedAt);

  const active = byDay.filter((d) => d.count > 0).map((d) => d.date).sort();
  let longest = { days: 0, start: undefined as string | undefined, end: undefined as string | undefined };
  let runStart = '';
  let runLen = 0;
  let prev = '';
  for (const d of active) {
    if (prev && Math.round(daysBetween(`${prev}T12:00:00Z`, `${d}T12:00:00Z`)) === 1) runLen++;
    else {
      runLen = 1;
      runStart = d;
    }
    if (runLen > longest.days) longest = { days: runLen, start: runStart, end: d };
    prev = d;
  }
  const activeSet = new Set(active);
  let currentStreak = 0;
  {
    const cursor = new Date(ctx.now.getFullYear(), ctx.now.getMonth(), ctx.now.getDate(), 12);
    if (!activeSet.has(localDate(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (activeSet.has(localDate(cursor))) {
      currentStreak++;
      cursor.setDate(cursor.getDate() - 1);
    }
  }
  const busiest = byDay.reduce<{ date: string; count: number } | null>((b, d) => (d.count > (b?.count ?? 0) ? d : b), null);
  const totalDays = byDay.reduce((s, d) => s + d.count, 0);
  const weekendDays = byDay.reduce((s, d) => {
    const wd = new Date(`${d.date}T12:00:00Z`).getUTCDay();
    return s + (wd === 0 || wd === 6 ? d.count : 0);
  }, 0);

  // ---------------- top repos ----------------
  type RepoRow = { name: string; url?: string; isPrivate: boolean; language?: string; commits: number; prs: number; reviews: number };
  const repoRows = new Map<string, RepoRow>();
  const row = (name: string, init: Partial<RepoRow> = {}) => {
    let r = repoRows.get(name);
    if (!r) {
      r = { name, isPrivate: false, commits: 0, prs: 0, reviews: 0, ...init };
      repoRows.set(name, r);
    }
    return r;
  };
  if (c && c.byRepo.length) {
    for (const r of c.byRepo) {
      const x = row(r.name, { url: r.url, isPrivate: r.isPrivate, language: r.language });
      x.commits += r.commits;
      x.prs += r.prs;
      x.reviews += r.reviews;
    }
  } else {
    for (const cm of commits) row(cm.repo.name, { isPrivate: cm.repo.isPrivate, url: `https://github.com/${cm.repo.name}` }).commits++;
    for (const p of authored) row(p.repo.name, { isPrivate: p.repo.isPrivate, language: p.repo.language }).prs++;
    for (const { pr } of myRevs) row(pr.repo.name, { isPrivate: pr.repo.isPrivate, language: pr.repo.language }).reviews++;
  }
  const repoLang = new Map((ds.repos ?? []).map((r) => [r.name, r.language]));
  const topRepos = [...repoRows.values()]
    .sort((a, b) => b.commits + 2 * b.prs + b.reviews - (a.commits + 2 * a.prs + a.reviews) || a.name.localeCompare(b.name))
    .slice(0, 10)
    .map((r) => {
      const hidden = ctx.isPrivate(r.name) && ctx.repoName(r.name) !== r.name;
      const out: GitHubStats['topRepos'][number] = {
        name: ctx.repoName(r.name),
        isPrivate: r.isPrivate || ctx.isPrivate(r.name),
        commits: r.commits,
        prs: r.prs,
        reviews: r.reviews,
      };
      if (r.url && !hidden) out.url = r.url;
      const lang = r.language ?? repoLang.get(r.name);
      if (lang) out.language = lang;
      return out;
    });

  // ---------------- languages ----------------
  const langBytes = new Map<string, { bytes: number; color?: string }>();
  const weight = new Map((c?.byRepo ?? []).map((r) => [r.name, Math.max(1, r.commits)]));
  for (const r of ds.repos ?? []) {
    const w = weight.get(r.name) ?? 1;
    for (const l of r.languages) {
      const e = langBytes.get(l.name) ?? { bytes: 0, color: l.color };
      e.bytes += l.bytes * w;
      e.color = e.color ?? l.color;
      langBytes.set(l.name, e);
    }
  }
  if (!langBytes.size) {
    for (const r of c?.byRepo ?? []) if (r.language) {
      const e = langBytes.get(r.language) ?? { bytes: 0, color: r.languageColor };
      e.bytes += Math.max(1, r.commits);
      langBytes.set(r.language, e);
    }
    for (const p of authored) if (p.repo.language) {
      const e = langBytes.get(p.repo.language) ?? { bytes: 0, color: p.repo.languageColor };
      e.bytes += 1;
      langBytes.set(p.repo.language, e);
    }
  }
  const topLangs = [...langBytes.entries()].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 8);
  const langTotal = topLangs.reduce((s, [, v]) => s + v.bytes, 0);
  const languages = langTotal > 0
    ? topLangs.map(([name, v]) => ({ name, ...(v.color ? { color: v.color } : {}), share: Math.round((v.bytes / langTotal) * 1000) / 1000 }))
    : [];
  if (languages.length) {
    // make shares sum to exactly 1
    const drift = 1 - languages.reduce((s, l) => s + l.share, 0);
    languages[0].share = Math.round((languages[0].share + drift) * 1000) / 1000;
  }

  // ---------------- PRs ----------------
  const mergeHours = merged.map((p) => ({ p, h: (ms(p.mergedAt) - ms(p.createdAt)) / HOUR_MS })).filter((x) => Number.isFinite(x.h));
  const prReceipt = (p: (typeof merged)[number], metric: string): Receipt =>
    ctx.receipt({ repo: p.repo, suffix: `#${p.number}`, title: p.title, url: p.url, at: p.mergedAt ?? p.createdAt, metric });
  const fastest = mergeHours.reduce<(typeof mergeHours)[number] | null>((b, x) => (!b || x.h < b.h ? x : b), null);
  const slowest = mergeHours.reduce<(typeof mergeHours)[number] | null>((b, x) => (!b || x.h > b.h ? x : b), null);
  const sized = authored.filter((p) => linesOf(p) !== null);
  const biggest = sized.reduce<(typeof sized)[number] | null>((b, p) => (!b || linesOf(p)! > linesOf(b)! ? p : b), null);
  const mergedCount = n ? n.prsMerged : prsMergedList;
  const closedCount = n ? n.prsClosedUnmerged : prsClosedList;

  // ---------------- reviews ----------------
  const responseHours: number[] = [];
  for (const pr of ds.reviewedPrs ?? []) {
    const first = myReviews(pr, login).find((r) => r.state !== 'PENDING');
    if (!first || !inRange(first.submittedAt, range)) continue;
    const h = (ms(first.submittedAt) - reviewAnchor(pr, first, login)) / HOUR_MS;
    if (Number.isFinite(h) && h >= 0) responseHours.push(h);
  }
  const authorsReviewed = new Map<string, number>();
  for (const pr of ds.reviewedPrs ?? []) if (myReviews(pr, login).some((r) => inRange(r.submittedAt, range))) bump(authorsReviewed, pr.author);
  const reviewersOfYou = new Map<string, number>();
  for (const pr of authored) {
    const seen = new Set<string>();
    for (const r of pr.reviews) {
      const who = r.author;
      if (who.toLowerCase() === login.toLowerCase() || /\[bot\]$/i.test(who) || seen.has(who)) continue;
      seen.add(who);
      bump(reviewersOfYou, who);
    }
  }

  // ---------------- commits ----------------
  const aiNames = new Map<string, number>();
  let aiCount = 0;
  const words = new Map<string, number>();
  let subjLen = 0;
  let shortest: (typeof commits)[number] | null = null;
  let longestC: (typeof commits)[number] | null = null;
  for (const cm of commits) {
    const ai = isAiCommit(cm.message);
    if (ai.ai) {
      aiCount++;
      for (const name of new Set(ai.names)) bump(aiNames, name);
    }
    const subj = subjectOf(cm.message);
    subjLen += subj.length;
    if (subj && (!shortest || subj.length < subjectOf(shortest.message).length)) shortest = cm;
    if (!longestC || subj.length > subjectOf(longestC.message).length) longestC = cm;
    const body = subj.toLowerCase().replace(/^[a-z]+(\([^)]*\))?!?:\s*/, '');
    for (const w of body.match(/[a-z][a-z'-]{2,}/g) ?? []) if (!STOPWORDS.has(w)) bump(words, w);
  }
  const commitReceipt = (cm: (typeof commits)[number], metric: string): Receipt =>
    ctx.receipt({ repo: cm.repo, suffix: `@${shortSha(cm.sha)}`, title: subjectOf(stripTrailersSafe(cm.message)), url: cm.url, at: cm.authoredAt, metric });

  return {
    totals: {
      contributions: c?.total ?? totalDays,
      commits: c?.commits ?? ds.totalsReported?.commits ?? commits.length,
      prsOpened: n?.prsOpened ?? c?.prs ?? authored.length,
      prsMerged: mergedCount,
      prsClosedUnmerged: closedCount,
      prsOpenNow: ds.totalsReported?.openAuthoredPrs ?? ds.openAuthoredPrs?.length ?? 0,
      reviewsGiven: c?.reviews ?? n?.prsReviewed ?? reviewedPrCount,
      approvals: myRevs.filter((x) => x.r.state === 'APPROVED').length,
      changesRequestedGiven: myRevs.filter((x) => x.r.state === 'CHANGES_REQUESTED').length,
      issuesOpened: n?.issuesOpened ?? c?.issues ?? (ds.issues ?? []).filter((i) => inRange(i.createdAt, range)).length,
      comments: comments.filter((x) => x.kind === 'issue').length,
      reposContributedTo: c?.reposWithCommits ?? new Set(commits.map((x) => x.repo.name)).size,
      reposOwned: ds.repos?.length ?? 0,
      reposCreated: c?.reposCreated ?? (ds.repos ?? []).filter((r) => inRange(r.createdAt, range)).length,
      restrictedContributions: c?.restricted ?? 0,
      linesAdded,
      linesDeleted,
    },
    activity: {
      byDay,
      byHour: hours.map((count, hour) => ({ hour, count })),
      byWeekday: weekdays.map((count, weekday) => ({ weekday, count })),
      longestStreak: longest.days ? longest : { days: 0 },
      currentStreak,
      busiestDay: busiest && busiest.count > 0 ? { date: busiest.date, count: busiest.count } : null,
      weekendShare: totalDays > 0 ? Math.round((weekendDays / totalDays) * 1000) / 1000 : 0,
    },
    topRepos,
    languages,
    prs: {
      medianHoursToMerge: mergeHours.length ? round1(median(mergeHours.map((x) => x.h))!) : null,
      avgHoursToMerge: mergeHours.length ? round1(mergeHours.reduce((s, x) => s + x.h, 0) / mergeHours.length) : null,
      fastestMerge: fastest ? prReceipt(fastest.p, `merged in ${fmtDuration(fastest.h * 3600)}`) : null,
      slowestMerge: slowest ? prReceipt(slowest.p, `merged after ${fmtDuration(slowest.h * 3600)}`) : null,
      biggest: biggest
        ? ctx.receipt({
            repo: biggest.repo,
            suffix: `#${biggest.number}`,
            title: biggest.title,
            url: biggest.url,
            at: biggest.createdAt,
            metric: `+${fmt(biggest.additions ?? 0)} / −${fmt(biggest.deletions ?? 0)} across ${fmt(biggest.changedFiles ?? 0)} files`,
          })
        : null,
      avgLinesChanged: sized.length ? Math.round(sized.reduce((s, p) => s + linesOf(p)!, 0) / sized.length) : null,
      mergeRate: mergedCount + closedCount > 0 ? Math.round((mergedCount / (mergedCount + closedCount)) * 1000) / 1000 : null,
    },
    reviews: {
      medianResponseHours: responseHours.length ? round1(median(responseHours)!) : null,
      topAuthorsYouReviewed: topN(authorsReviewed, 5).map(([l, count]) => ({ login: l, count })),
      topReviewersOfYou: topN(reviewersOfYou, 5).map(([l, count]) => ({ login: l, count })),
    },
    commits: {
      analyzed: commits.length,
      total: ds.totalsReported?.commits ?? c?.commits ?? commits.length,
      aiCoauthored: aiCount,
      aiCoauthors: topN(aiNames, 5).map(([name, count]) => ({ name, count })),
      avgSubjectLength: commits.length ? round1(subjLen / commits.length) : 0,
      shortest: shortest ? commitReceipt(shortest, `${subjectOf(shortest.message).length} chars`) : null,
      longest: longestC ? commitReceipt(longestC, `${subjectOf(longestC.message).length} chars`) : null,
      topWords: topN(words, 10).map(([word, count]) => ({ word, count })),
    },
  };
}

function stripTrailersSafe(message: string): string {
  try {
    return stripTrailers(message);
  } catch {
    return message;
  }
}

