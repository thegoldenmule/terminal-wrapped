/**
 * The Year: acts and beats built from the dataset. Pure and deterministic.
 *
 * Each act tries its beats in table order and keeps at most 2 full beats and 1 teaser. A full beat
 * is skipped when it states a number that is also some charge's `stat` (no double jokes).
 */
import type { ActId, Basis, GitHubShameId, GitHubStory, ShameReport, StoryAct, StoryBeat, StoryMonth, StoryShape } from '../../analytics/models';
import { basisOf, onFile } from '../detectors/common';
import { commitMessages } from '../detectors/text';
import { inRange } from '../range';
import type { DetectorContext, GhPullRequest, GitHubDataset, ShameDraft } from '../types';
import { DAY_MS, fmt, isBotPr, localDate, median, ms, pct, plural, round1 } from '../util';
import { calendarFacts, fmtDay, monthLabel, monthName, monthYear, sum, usesHalfOpening, weekdayOf, type CalendarFacts } from './facts';

/** A stated quantity: a count, or a percentage written as "14%". */
type Num = number | `${number}%`;

/** A full beat plus the quantities it states (dates excluded), for the no-double-joke rule. */
interface Candidate {
  beat: StoryBeat;
  nums: Num[];
}

type Charges = Map<GitHubShameId, { basis: Basis }>;

interface Inputs {
  ds: GitHubDataset;
  ctx: DetectorContext;
  cal: CalendarFacts | null;
  months: StoryMonth[];
  shape: StoryShape;
  charges: Charges;
}

const full = (id: string, headline: string, body: string, extra: Partial<StoryBeat> = {}): StoryBeat => ({
  id,
  kind: 'full',
  basis: 'exact',
  headline,
  body,
  receipts: [],
  ...extra,
});

// ------------------------------------------------------------------ shape

export function storyShape(cal: CalendarFacts | null): StoryShape {
  if (!cal) return 'unknown';
  const { total: N, activeDays: A, periodDays: D, halfDays: H, days } = cal;
  if (N < 100 || A < Math.min(30, D / 4)) return 'quiet';
  const third = Math.round(days.length / 3);
  const share = (slice: CalendarFacts['days']) => sum(slice.map((d) => d.count)) / N;
  if (share(days.slice(days.length - third)) >= 0.55) return 'late-surge';
  if (share(days.slice(0, third)) >= 0.55) return 'early-burnout';
  if (H / D <= 0.12) return 'spiky';
  return 'steady';
}

// ---------------------------------------------------------------- opening

function opening(ds: GitHubDataset, ctx: DetectorContext, cal: CalendarFacts | null): GitHubStory['opening'] {
  const half = usesHalfOpening(cal);
  if (half) {
    return {
      headline: `${plural(half.total, 'contribution')}. Half in ${plural(half.halfDays, 'day')}.`,
      body: 'Pacing yourself was considered, and rejected.',
      basis: 'exact',
    };
  }
  if (cal && cal.total > 0) {
    return {
      headline: `${plural(cal.total, 'contribution')}, spread across ${plural(cal.activeDays, 'day')} like a reasonable person.`,
      body: 'Mostly. We checked.',
      basis: 'exact',
    };
  }
  if (cal) return { headline: 'No contributions. A spotless record, technically.', body: 'Nothing to review, nothing to revert. Efficient.', basis: 'exact' };
  // No calendar: say what was read, never what exists.
  const prs = (ds.authoredPrs ?? []).filter((p) => inRange(p.createdAt, ctx)).length;
  const commits = (ds.commits ?? []).filter((c) => inRange(c.authoredAt, ctx)).length;
  const read = [prs ? plural(prs, 'pull request') : '', commits ? plural(commits, 'commit') : ''].filter(Boolean);
  return {
    headline: read.length ? `${read.join(' and ')} on file. The ones GitHub admitted to.` : 'No calendar. GitHub is protecting you.',
    body: 'GitHub kept the calendar to itself. Rude, but relatable.',
    basis: 'sample',
  };
}

// ----------------------------------------------------------------- months

function storyMonths(ds: GitHubDataset, ctx: DetectorContext, cal: CalendarFacts | null): StoryMonth[] {
  if (!ds.months) return [];
  return ds.months.map((m, i) => {
    const contributions = cal
      ? sum(cal.days.filter((d) => d.date >= m.from && d.date <= m.to).map((d) => d.count))
      : m.commits + m.restricted;
    const leader = m.topRepos[0];
    const out: StoryMonth = {
      label: monthLabel(m.from),
      from: m.from,
      to: m.to,
      full: m.full,
      contributions,
      prsOpened: ds.monthlyPrs?.[i]?.opened ?? null,
      prsMerged: ds.monthlyPrs?.[i]?.merged ?? null,
    };
    if (leader && leader.commits > 0) out.topRepo = ctx.repoName(leader.name);
    return out;
  });
}

/** Month leaders by raw name (null when GitHub named no repo), aligned with ds.months. */
function leaders(ds: GitHubDataset): (string | null)[] {
  return (ds.months ?? []).map((m) => (m.topRepos[0] && m.topRepos[0].commits > 0 ? m.topRepos[0].name : null));
}

// ------------------------------------------------------------------ alibi

function silence({ cal }: Inputs): Candidate | null {
  if (!cal) return null;
  let best: { from: number; to: number } | null = null;
  let lastActive = -1;
  cal.days.forEach((d, i) => {
    if (d.count === 0) return;
    if (lastActive >= 0 && i - lastActive - 1 > 0) {
      const gap = { from: lastActive + 1, to: i - 1 };
      if (!best || gap.to - gap.from > best.to - best.from) best = gap;
    }
    lastActive = i;
  });
  if (!best) return null;
  const { from, to } = best as { from: number; to: number };
  const g = to - from + 1;
  if (g < 10) return null;
  const back = cal.days[to + 1].count;
  const f = cal.days[from].date;
  const t = cal.days[to].date;
  return {
    beat: full('silence', `${fmt(g)} blank days, then a comeback.`, `${fmtDay(f)} to ${fmtDay(t)}. First day back: ${plural(back, 'contribution')}. ${back >= 5 ? 'Easing in, clearly.' : 'A gentle return. Very out of character.'}`, {
      mark: { from: f, to: t },
    }),
    nums: [g, back],
  };
}

function quietMonth({ cal, months }: Inputs): Candidate | null {
  if (!cal) return null;
  const fulls = months.filter((m) => m.full);
  if (fulls.length < 3) return null;
  const med = median(fulls.map((m) => m.contributions)) ?? 0;
  if (!(med > 0)) return null;
  const low = fulls.reduce((a, b) => (b.contributions < a.contributions ? b : a));
  if (low.contributions > 0.25 * med) return null;
  const n = low.contributions;
  return {
    beat: full('quiet-month', n === 0 ? `${monthName(low.from)}: nothing. The one month with boundaries.` : `${monthName(low.from)}: ${plural(n, 'contribution')}. Your one reasonable month.`, 'The other months did not take the hint.', {
      mark: { from: low.from, to: low.to },
    }),
    nums: n ? [n] : [],
  };
}

function weekend({ cal }: Inputs): Candidate | null {
  if (!cal || cal.total < 100) return null;
  const wk = sum(cal.days.filter((d) => [0, 6].includes(weekdayOf(d.date))).map((d) => d.count));
  const share = wk / cal.total;
  const p = pct(wk, cal.total);
  if (share <= 0.05) return { beat: full('weekend', `${p}% on weekends. Boundaries. How quaint.`, 'HR would like to frame this.'), nums: [`${p}%`] };
  if (share >= 0.35) return { beat: full('weekend', `${p}% on weekends. Saturday is a workday now.`, 'Your weekends have been reassigned to the backlog.'), nums: [`${p}%`] };
  return null;
}

function streak({ cal }: Inputs, shown: Set<string>): Candidate | null {
  if (!cal || ['silence', 'quiet-month', 'weekend'].some((id) => shown.has(id))) return null;
  let best = { len: 0, end: -1 };
  let run = 0;
  cal.days.forEach((d, i) => {
    run = d.count > 0 ? run + 1 : 0;
    if (run > best.len) best = { len: run, end: i };
  });
  if (best.len < 7) return null;
  const f = cal.days[best.end - best.len + 1].date;
  const t = cal.days[best.end].date;
  return {
    beat: full('streak', `${fmt(best.len)} days in a row. Very well-adjusted.`, `${fmtDay(f)} to ${fmtDay(t)}. Rest days are for people with fewer branches.`, { mark: { from: f, to: t } }),
    nums: [best.len],
  };
}

// ----------------------------------------------------------------- flings

function privacyFootnote(ds: GitHubDataset): string | undefined {
  const n = ds.months ? sum(ds.months.map((m) => m.restricted)) : (ds.contributions?.restricted ?? 0);
  return n > 0 ? `${plural(n, 'contribution')} went to repos GitHub won't name to us. Your best work, surely.` : undefined;
}

const times = (r: number) => (r === 1 ? 'once' : r === 2 ? 'twice' : `${fmt(r)} times`);

/** Runs of the same leader; a different leader ends a run, an unnamed month does not. */
function leaderRuns(ls: (string | null)[]): Map<string, number> {
  const runs = new Map<string, number>();
  let prev: string | null = null;
  for (const l of ls) {
    if (l === null) continue;
    if (l !== prev) runs.set(l, (runs.get(l) ?? 0) + 1);
    prev = l;
  }
  return runs;
}

function favourites({ ds, ctx }: Inputs): Candidate | null {
  const named = leaders(ds).filter((l): l is string => l !== null);
  const k = new Set(named).size;
  if (k < 3) return null;
  const runs = [...leaderRuns(leaders(ds)).entries()]
    .filter(([, r]) => r >= 2)
    .sort((a, b) => b[1] - a[1] || named.filter((x) => x === b[0]).length - named.filter((x) => x === a[0]).length || a[0].localeCompare(b[0]));
  const body = runs.length
    ? `You left **${ctx.repoName(runs[0][0])}** and came back ${times(runs[0][1] - 1)}. It took you back. Of course it did.`
    : 'None of them were told about the others.';
  return { beat: full('favourites', `${fmt(k)} favourites. Commitment issues.`, body), nums: [k, named.length] };
}

function longFling({ ds, ctx }: Inputs): Candidate | null {
  const ls = leaders(ds);
  const named = ls.filter((l): l is string => l !== null);
  // One leader for every named month is monogamy, a stronger statement of the same thing.
  if (new Set(named).size <= 1) return null;
  let best = { len: 0, name: '' };
  let run = 0;
  ls.forEach((l, i) => {
    run = l !== null && l === ls[i - 1] ? run + 1 : l !== null ? 1 : 0;
    if (l !== null && run > best.len) best = { len: run, name: l };
  });
  if (best.len < 3) return null;
  return {
    beat: full('long-fling', `${fmt(best.len)} months with one repo. Met the parents?`, `**${ctx.repoName(best.name)}**. At this point you should be splitting rent.`),
    nums: [best.len],
  };
}

function monogamy({ ds, ctx }: Inputs, shown: Set<string>): Candidate | null {
  if (shown.has('favourites')) return null;
  const named = leaders(ds).filter((l): l is string => l !== null);
  if (named.length < 3 || new Set(named).size !== 1) return null;
  return { beat: full('monogamy', 'One repo, every month. Loyal, or trapped.', `**${ctx.repoName(named[0])}** never once had to share you. Must be nice.`), nums: [] };
}

// ----------------------------------------------------------------- bender

function bestDay(cal: CalendarFacts | null): CalendarFacts['days'][number] | null {
  if (!cal) return null;
  const best = cal.days.reduce<CalendarFacts['days'][number] | null>((a, d) => (!a || d.count > a.count ? d : a), null);
  return best && best.count > 0 ? best : null;
}

function peakVsMonth({ cal, months }: Inputs): Candidate | null {
  const best = bestDay(cal);
  if (!best) return null;
  const beaten = months.filter((m) => m.full && m.contributions < best.count);
  if (!beaten.length) return null;
  const m = beaten.reduce((a, b) => (b.contributions > a.contributions ? b : a));
  return {
    beat: full('peak-vs-month', `${fmtDay(best.date)}: ${plural(best.count, 'contribution')}. More than all of ${monthName(m.from)}.`, `All of ${monthName(m.from)}: ${fmt(m.contributions)}. A balanced, healthy relationship with work.`, {
      mark: { from: best.date, to: best.date },
    }),
    nums: [best.count, m.contributions],
  };
}

function peakDay({ cal }: Inputs, shown: Set<string>): Candidate | null {
  if (shown.has('peak-vs-month')) return null;
  const best = bestDay(cal);
  if (!best || !cal) return null;
  const med = median(cal.days.filter((d) => d.count > 0).map((d) => d.count)) ?? 0;
  if (!(med > 0) || best.count < 3 * med) return null;
  return {
    beat: full('peak-day', `${fmtDay(best.date)}: ${plural(best.count, 'contribution')}. Normal behaviour.`, `A typical active day is ${fmt(med)}. This was not a typical day.`, {
      mark: { from: best.date, to: best.date },
    }),
    nums: [best.count, Math.round(med)],
  };
}

function prJump({ months }: Inputs): Candidate | null {
  let best: { a: StoryMonth; b: StoryMonth } | null = null;
  for (let i = 1; i < months.length; i++) {
    const [a, b] = [months[i - 1], months[i]];
    if (!a.full || !b.full || a.prsOpened === null || b.prsOpened === null) continue;
    if (b.prsOpened >= 20 && b.prsOpened >= 5 * Math.max(1, a.prsOpened) && (!best || b.prsOpened > best.b.prsOpened!)) best = { a, b };
  }
  if (!best) return null;
  const { a, b } = best;
  return {
    beat: full('pr-jump', `${monthName(a.from)}: ${plural(a.prsOpened!, 'PR')}. ${monthName(b.from)}: ${fmt(b.prsOpened!)}. Subtle.`, 'Somebody found the button.'),
    nums: [a.prsOpened!, b.prsOpened!],
  };
}

/** "3.7 days" | "17.5 hours" | "40 minutes" */
function every(days: number): string {
  const trim = (n: number) => String(round1(n)).replace(/\.0$/, '');
  if (days >= 2) return `${trim(days)} days`;
  if (days * 24 >= 1) return `${trim(days * 24)} hours`;
  return `${fmt(Math.max(1, days * 24 * 60))} minutes`;
}

function mergeRate({ ds, ctx }: Inputs, shown: Set<string>): Candidate | null {
  if (shown.has('pr-jump')) return null;
  const m = ds.counts?.prsMerged;
  if (m === undefined || m === null || m < 50) return null;
  return {
    beat: full('merge-rate', `${plural(m, 'pull request')} merged. Main stopped asking questions.`, `One every ${every(ctx.period.days / m)}. Very sustainable. Nobody is worried.`),
    nums: [m],
  };
}

// ------------------------------------------------------------ paper trail

/** How many of your commit messages (trailers aside) contain a word, out of how many. */
function commitsSaying(word: string, { ds, ctx }: Inputs): { n: number; total: number } {
  const re = new RegExp(`\\b${word}\\b`, 'i');
  const messages = commitMessages(ds, ctx).filter((m) => m.source === 'github');
  return { n: messages.filter((m) => re.test(m.text)).length, total: messages.length };
}

function fixWord(inp: Inputs): Candidate | null {
  const { n, total } = commitsSaying('fix', inp);
  if (!total || n < 20 || n / total < 0.05) return null;
  const p = pct(n, total);
  const b = basisOf(inp.ds, ['commits']);
  return { beat: full('fix-word', `${fmt(n)} commits${onFile(b)} say "fix". Some of them even fixed things.`, `That's ${p}% of them. Your words, not ours.`, b), nums: [n, `${p}%`] };
}

function blinkMerge({ ds, ctx }: Inputs): Candidate | null {
  const me = ctx.login.toLowerCase();
  let best: { pr: GhPullRequest; secs: number } | null = null;
  for (const pr of ds.authoredPrs ?? []) {
    if (pr.state !== 'MERGED' || !pr.mergedAt || isBotPr(pr) || pr.author.toLowerCase() !== me || !inRange(pr.createdAt, ctx)) continue;
    const secs = (ms(pr.mergedAt) - ms(pr.createdAt)) / 1000;
    if (!Number.isFinite(secs) || secs < 0 || secs >= 60) continue;
    if (!best || secs < best.secs) best = { pr, secs };
  }
  if (!best) return null;
  const s = Math.round(best.secs);
  const { pr } = best;
  const receipt = ctx.receipt({ repo: pr.repo, suffix: `#${pr.number}`, title: pr.title, url: pr.url, at: pr.mergedAt, metric: `merged ${s}s after opening` });
  return {
    beat: full('blink-merge', s < 1 ? 'Merged in under a second. Diligent.' : `Merged ${plural(s, 'second')} after opening. Diligent.`, s < 1 ? 'Trust, perfected.' : 'A thorough review, by hummingbird standards.', {
      ...basisOf(ds, ['prs']),
      receipts: [receipt],
    }),
    nums: s < 1 ? [] : [s],
  };
}

function wipWord(inp: Inputs, shown: Set<string>): Candidate | null {
  if (shown.has('fix-word')) return null;
  const { n } = commitsSaying('wip', inp);
  if (n < 10) return null;
  const b = basisOf(inp.ds, ['commits']);
  return { beat: full('wip-word', `${fmt(n)} commits${onFile(b)} say "wip". The progress is implied.`, 'Pushed as-is. Bold.', b), nums: [n] };
}

// ----------------------------------------------------------------- bodies

function oldestRepo({ ds, ctx }: Inputs): Candidate | null {
  const me = ctx.login.toLowerCase();
  const old = (ds.repos ?? [])
    .filter((r) => !r.isFork && !r.isArchived && (r.name.split('/')[0] ?? '').toLowerCase() === me)
    .filter((r) => Number.isFinite(ms(r.pushedAt)) && (ctx.now.getTime() - ms(r.pushedAt)) / DAY_MS >= 730)
    .sort((a, b) => a.pushedAt.localeCompare(b.pushedAt) || a.name.localeCompare(b.name))[0];
  if (!old) return null;
  const name = ctx.repoName(old.name);
  const days = (ctx.now.getTime() - ms(old.pushedAt)) / DAY_MS;
  const s = old.stars;
  const body = s > 0 ? `**${name}** has ${plural(s, 'star')}. ${s === 1 ? 'It still thinks' : 'They still think'} you're coming back.` : `**${name}**. Nobody has had the heart to tell it.`;
  const receipt = ctx.receipt({ repo: old.name, title: old.description, url: old.url, at: old.pushedAt, metric: `last push ${fmt(days)} days ago` });
  return {
    beat: full('oldest-repo', `Last push: ${monthYear(localDate(old.pushedAt))}. Any day now.`, body, { receipts: [receipt] }),
    nums: s > 0 ? [s] : [],
  };
}

function closedUnmerged({ ds }: Inputs): Candidate | null {
  const n = ds.counts?.prsClosedUnmerged;
  if (n === undefined || n === null || n < 10) return null;
  return { beat: full('closed-unmerged', `${plural(n, 'pull request')} closed, unmerged. Each one a brave idea.`, 'They all seemed great at the time.'), nums: [n] };
}

// ---------------------------------------------------------------- teasers

const TEASERS: Record<Exclude<ActId, 'alibi' | 'flings' | 'quiet-year'>, [GitHubShameId, string][]> = {
  bender: [
    ['friday-merges', 'About those Fridays. We\'ll circle back.'],
    ['force-pushes', 'History was edited. We\'ll get there.'],
  ],
  'paper-trail': [
    ['ai-coauthor', 'You had help. Lots of it.'],
    ['commit-crimes', 'We read your commit messages. We have regrets.'],
    ['fix-spiral', 'One fix led to another. And another.'],
  ],
  bodies: [
    ['ignored-reviews', 'Some people are still waiting on a review. From you.'],
    ['stale-prs', 'Some pull requests are still open. Optimistically.'],
    ['ghost-towns', 'It has neighbours. Equally lively.'],
  ],
};

function teaser(act: keyof typeof TEASERS, charges: Charges): StoryBeat | null {
  for (const [id, headline] of TEASERS[act]) {
    const c = charges.get(id);
    if (c) return { id: `${act}-teaser`, kind: 'teaser', basis: c.basis, headline, receipts: [], chargeId: id };
  }
  return null;
}

// -------------------------------------------------------------------- acts

type BeatFn = (inp: Inputs, shown: Set<string>) => Candidate | null;

const ACT_BEATS: Record<Exclude<ActId, 'quiet-year'>, BeatFn[]> = {
  alibi: [silence, quietMonth, weekend, streak],
  flings: [favourites, longFling, monogamy],
  bender: [peakVsMonth, peakDay, prJump, mergeRate],
  'paper-trail': [fixWord, blinkMerge, wipWord],
  bodies: [oldestRepo, closedUnmerged],
};

/**
 * The headline number of every charge's `stat` ("104 force pushes" -> 104, "71% mention Claude" ->
 * "71%"). Secondary numbers ("4 fixes in 41 min") are units, not the charge.
 */
export function statNumbers(items: { stat: string }[]): Set<Num> {
  const out = new Set<Num>();
  for (const i of items) {
    const m = /(\d[\d,]*(?:\.\d+)?)(\s*%)?/.exec(i.stat);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, ''));
    out.add(m[2] ? `${n}%` : n);
  }
  return out;
}

/**
 * A beat repeats a charge when it states the same percentage, or the same count of 10 or more.
 * Small counts collide by coincidence ("4 favourite repos", "4 --admin merges"); that is not a
 * repeated joke, and blocking it would empty the story.
 */
export function repeatsCharge(nums: Num[], taken: Set<Num>): boolean {
  return nums.some((n) => taken.has(n) && (typeof n === 'string' || n >= 10));
}

function takeBeats(fns: BeatFn[], inp: Inputs, taken: Set<Num>): StoryBeat[] {
  const shown = new Set<string>();
  const out: StoryBeat[] = [];
  for (const fn of fns) {
    if (out.length >= 2) break;
    const c = fn(inp, shown);
    if (!c || repeatsCharge(c.nums, taken)) continue;
    out.push(c.beat);
    shown.add(c.beat.id);
  }
  return out;
}

function intro(id: ActId, inp: Inputs): string {
  const custom = inp.ctx.period.kind === 'custom';
  const year = custom ? 'The period' : 'The year';
  switch (id) {
    case 'alibi':
      return inp.shape === 'late-surge' ? `${year} saved itself for the end. Fashionably late.` : inp.shape === 'early-burnout' ? `${year} front-loaded everything. Bold strategy.` : 'First, some scheduling choices. Bold ones.';
    case 'flings':
      return 'Every month had a favourite. We kept track, unfortunately.';
    case 'bender':
      return inp.shape === 'late-surge' ? 'Then something got into you.' : inp.shape === 'early-burnout' ? 'It started strong. Very strong. Too strong.' : 'And then there were days like these.';
    case 'paper-trail':
      return 'You put it in writing. Repeatedly.';
    case 'bodies':
      return 'Some of this predates the period. Mentioning it anyway, because we can.';
    case 'quiet-year':
      return 'A low profile. We looked anyway.';
  }
}

const TITLES: Record<ActId, string> = {
  alibi: 'Scheduling Choices',
  flings: 'Situationships',
  bender: 'Peak You',
  'paper-trail': 'In Writing',
  bodies: 'The Graveyard',
  'quiet-year': 'The Low-Profile Year',
};

function act(id: ActId, beats: StoryBeat[], inp: Inputs): StoryAct {
  const title = id === 'quiet-year' && inp.ctx.period.kind === 'custom' ? 'The Low-Profile Period' : TITLES[id];
  return { id, title, intro: intro(id, inp), beats };
}

function quietBeats(inp: Inputs, taken: Set<Num>): StoryBeat[] {
  const { cal } = inp;
  const fns: BeatFn[] = [
    () => {
      const best = bestDay(cal);
      if (!best || best.count < 5) return null;
      return {
        beat: full('quiet-day', `${fmtDay(best.date)}: ${plural(best.count, 'contribution')}. Steady on.`, "Let's not get carried away.", { mark: { from: best.date, to: best.date } }),
        nums: [best.count],
      };
    },
    () => {
      if (!cal || cal.activeDays === 0) return null;
      return {
        beat: full('quiet-count', `${plural(cal.activeDays, 'active day')} out of ${fmt(cal.periodDays)}. Very curated.`, 'Quality over quantity, we assume.'),
        nums: [cal.activeDays, cal.periodDays],
      };
    },
  ];
  return takeBeats(fns, inp, taken);
}

// -------------------------------------------------------------------- main

/** `report.callbacks` is still empty here: callbacks are built from the finished story. */
export function buildStory(ds: GitHubDataset, ctx: DetectorContext, drafts: ShameDraft[], report: ShameReport): GitHubStory {
  const cal = calendarFacts(ds, ctx);
  const shape = storyShape(cal);
  const items: { id: GitHubShameId; stat: string; basis: Basis }[] = report.items.length ? report.items : drafts;
  const charges: Charges = new Map(items.map((i) => [i.id, { basis: i.basis }]));
  const inp: Inputs = { ds, ctx, cal, months: storyMonths(ds, ctx, cal), shape, charges };
  const taken = statNumbers(items);

  const acts: StoryAct[] = [];
  const push = (id: ActId, beats: StoryBeat[]) => {
    if (beats.length) acts.push(act(id, beats, inp));
  };
  const withTeaser = (id: keyof typeof TEASERS) => {
    const beats = takeBeats(ACT_BEATS[id], inp, taken);
    const t = teaser(id, charges);
    return t ? [...beats, t] : beats;
  };

  if (shape === 'quiet') {
    push('quiet-year', quietBeats(inp, taken));
    push('bodies', withTeaser('bodies'));
  } else {
    push('alibi', takeBeats(ACT_BEATS.alibi, inp, taken));
    const note = privacyFootnote(ds);
    push(
      'flings',
      // the privacy note goes on the first beat only; repeating it on each card reads as a glitch
      takeBeats(ACT_BEATS.flings, inp, taken).map((b, i) => (note && i === 0 ? { ...b, footnote: note } : b)),
    );
    push('bender', withTeaser('bender'));
    push('paper-trail', withTeaser('paper-trail'));
    push('bodies', withTeaser('bodies'));
  }

  const n = items.length;
  return {
    shape,
    opening: opening(ds, ctx, cal),
    months: inp.months,
    acts,
    closing: n ? `${plural(n, 'thing')} we couldn't help noticing. Worst first.` : "Nothing to report. That's the most suspicious thing on here.",
  };
}
