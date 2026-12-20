import { strict as assert } from 'assert';
import { describe, test } from 'node:test';
import type { Coverage, GitHubShameId, GitHubStory, Period, ShameReport, StoryBeat } from '../../analytics/models';
import { buildPersona } from '../../analytics/persona';
import { rankShame } from '../../analytics/shameScore';
import { daysAgo, LOGIN, makeCtx, makeDataset, makePr, makeRepo, makeRepoRef, NOW, PERIOD } from '../__fixtures__/factories';
import type { GhMonth, GitHubDataset, ShameDraft } from '../types';
import { buildStory, repeatsCharge, statNumbers } from './index';
import { buildCallbacks } from './callbacks';

process.env.TZ = 'UTC';

// ------------------------------------------------------------------ helpers

/** The 365 days of PERIOD (2025-12-21 .. 2026-12-20). Index 0 is a Sunday. */
const DATES = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2025, 11, 21 + i)).toISOString().slice(0, 10));
const idx = (date: string) => DATES.indexOf(date);
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const isWeekend = (date: string) => [0, 6].includes(weekday(date));

type Leader = string | null;

/** A dataset whose calendar is `count(date, i)`, with calendar months and optional monthly leaders. */
function cal(count: (date: string, i: number) => number, over: Partial<GitHubDataset> = {}, opts: { leaders?: Leader[]; restricted?: number } = {}): GitHubDataset {
  const calendar = DATES.map((date, i) => ({ date, count: count(date, i), weekday: weekday(date) }));
  const byMonth = new Map<string, typeof calendar>();
  for (const d of calendar) byMonth.set(d.date.slice(0, 7), [...(byMonth.get(d.date.slice(0, 7)) ?? []), d]);
  const months: GhMonth[] = [...byMonth.values()].map((days, m) => {
    const last = new Date(Date.UTC(Number(days[0].date.slice(0, 4)), Number(days[0].date.slice(5, 7)), 0)).getUTCDate();
    const leader = opts.leaders?.[m] ?? null;
    return {
      from: days[0].date,
      to: days[days.length - 1].date,
      full: days[0].date.endsWith('-01') && Number(days[days.length - 1].date.slice(8)) === last,
      commits: days.reduce((s, d) => s + d.count, 0),
      restricted: m === 1 ? (opts.restricted ?? 0) : 0,
      topRepos: leader ? [{ name: leader, isPrivate: false, commits: 10 }] : [],
    };
  });
  const total = calendar.reduce((s, d) => s + d.count, 0);
  return makeDataset({
    contributions: { total, commits: total, prs: 0, reviews: 0, issues: 0, restricted: opts.restricted ?? 0, reposWithCommits: 0, reposCreated: 0, calendar },
    months,
    ...over,
  });
}

/** Spread `total` over `days` as evenly as possible, earlier days first. */
function spread(total: number, days: string[]): Map<string, number> {
  const out = new Map<string, number>();
  days.forEach((d, i) => out.set(d, Math.floor(total / days.length) + (i < total % days.length ? 1 : 0)));
  return out;
}

const FLAT = () => 2;

const draft = (id: GitHubShameId, stat = `1 ${id}`, basis: 'exact' | 'sample' = 'exact'): ShameDraft => ({
  id,
  title: id,
  stat,
  summary: '',
  count: 1,
  severity: 1,
  receipts: [],
  basis,
});

function report(drafts: ShameDraft[]): ShameReport {
  const items = rankShame(drafts);
  return {
    score: 0,
    scoreLabel: '',
    items,
    persona: buildPersona(items, 0),
    callbacks: [],
    wrongTally: { total: 0, reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0 },
  };
}

function story(ds: GitHubDataset, drafts: ShameDraft[] = [], ctxOver: Parameters<typeof makeCtx>[1] = {}): GitHubStory {
  return buildStory(ds, makeCtx(ds, ctxOver), drafts, report(drafts));
}

const beats = (s: GitHubStory): StoryBeat[] => s.acts.flatMap((a) => a.beats);
const beat = (s: GitHubStory, id: string): StoryBeat | undefined => beats(s).find((b) => b.id === id);
const has = (s: GitHubStory, id: string) => !!beat(s, id);
const actIds = (s: GitHubStory) => s.acts.map((a) => a.id);

const covOf = (complete: boolean): Coverage => ({ read: 30, total: complete ? 30 : 300, monthsRead: 13, monthsTotal: 13, complete });
const coverage = (prs: boolean, commitsTotal: number | null = null) => ({
  prs: covOf(prs),
  commits: { read: 10, total: commitsTotal, monthsRead: 13, monthsTotal: 13, complete: false },
  reviews: covOf(true),
  comments: covOf(true),
});

const CUSTOM: Period = { label: 'Mar–May 2026', kind: 'custom', from: '2026-03-01', to: '2026-05-31', days: 92, clamped: false };
const customCtx = { period: CUSTOM, from: new Date('2026-03-01T00:00:00Z'), to: new Date('2026-05-31T23:59:59Z') };

// ------------------------------------------------------------------- shape

describe('shape', () => {
  test('unknown without a calendar; steady for a flat year', () => {
    assert.equal(story(makeDataset()).shape, 'unknown');
    assert.equal(story(cal(() => 0, {}, {}), [], {}).shape, 'quiet');
    assert.equal(story(cal(FLAT)).shape, 'steady');
  });

  test('quiet: N < 100, at and around the threshold', () => {
    const first = (k: number, c: (i: number) => number) => (_: string, i: number) => (i >= 10 && i < 10 + k ? c(i) : 0);
    assert.equal(story(cal(first(33, () => 3))).shape, 'quiet', 'N = 99');
    assert.notEqual(story(cal(first(33, (i) => (i === 10 ? 4 : 3)))).shape, 'quiet', 'N = 100');
    assert.notEqual(story(cal(first(33, (i) => (i === 10 ? 5 : 3)))).shape, 'quiet', 'N = 101');
  });

  test('quiet: fewer than min(30, D/4) active days', () => {
    const days = (k: number) => (_: string, i: number) => (i % 12 === 0 && i / 12 < k ? 4 : 0);
    assert.equal(story(cal(days(29))).shape, 'quiet', '29 active days');
    assert.notEqual(story(cal(days(30))).shape, 'quiet', '30 active days');
    assert.notEqual(story(cal(days(31))).shape, 'quiet', '31 active days');
    // a 92-day custom period needs 23 (D/4), not 30
    const inMarch = (k: number) => (d: string) => (d >= '2026-03-01' && d < '2026-06-01' && (idx(d) - idx('2026-03-01')) % 4 === 0 && (idx(d) - idx('2026-03-01')) / 4 < k ? 5 : 0);
    assert.equal(story(cal(inMarch(22)), [], customCtx).shape, 'quiet');
    assert.notEqual(story(cal(inMarch(23)), [], customCtx).shape, 'quiet');
  });

  test('late-surge and early-burnout: 55% in the last or first third', () => {
    // thirds of 365 days: first 122, last 122
    const lastThird = DATES.slice(243);
    const firstThird = DATES.slice(0, 122);
    const middle = DATES.slice(122, 243);
    const split = (heavy: string[], h: number, light: string[], l: number) => {
      const m = new Map([...spread(h, heavy.slice(0, h)), ...spread(l, light.slice(0, l))]);
      return cal((d) => m.get(d) ?? 0);
    };
    assert.equal(story(split(lastThird, 55, middle, 45)).shape, 'late-surge');
    assert.equal(story(split(lastThird, 56, middle, 44)).shape, 'late-surge');
    assert.equal(story(split(lastThird, 54, middle, 46)).shape, 'steady');
    assert.equal(story(split(firstThird, 55, middle, 45)).shape, 'early-burnout');
    assert.equal(story(split(firstThird, 56, middle, 44)).shape, 'early-burnout');
    assert.equal(story(split(firstThird, 54, middle, 46)).shape, 'steady');
  });

  test('spiky: half of N in at most 12% of the days', () => {
    // k big days of 7, as many 1s as the big days hold, spread across the year: H = k
    const spiky = (k: number) => {
      const big = new Set(Array.from({ length: k }, (_, j) => Math.round((j * 365) / k)));
      let small = 7 * k;
      return cal((_, i) => (big.has(i) ? 7 : small-- > 0 ? 1 : 0));
    };
    assert.equal(story(spiky(43)).shape, 'spiky', 'H/D = 0.118');
    assert.equal(story(spiky(44)).shape, 'steady', 'H/D = 0.121');
  });
});

// ----------------------------------------------------------------- opening

describe('opening', () => {
  const halfIn = (k: number) => {
    // k days of 2 and 2k days of 1: half of N sits in exactly k days
    const big = new Set(Array.from({ length: k }, (_, j) => Math.round((j * 365) / k)));
    let small = 2 * k;
    return cal((_, i) => (big.has(i) ? 2 : small-- > 0 ? 1 : 0));
  };

  test('N >= 100 and H/D <= 0.25: half of them in H days', () => {
    const s = story(halfIn(91));
    assert.equal(s.opening.headline, '364 contributions. Half of them in 91 days.');
    assert.equal(s.opening.body, "We'd like to ask about the other 274.");
    assert.equal(s.opening.basis, 'exact');
    assert.equal(story(halfIn(92)).opening.headline, '368 contributions across 276 days.', 'H/D = 0.252');
  });

  test('calendar with contributions, calendar with none, no calendar', () => {
    const flat = story(cal(FLAT));
    assert.equal(flat.opening.headline, '730 contributions across 365 days.');
    assert.equal(flat.opening.body, 'We have questions about most of them.');
    const none = story(cal(() => 0));
    assert.deepEqual(none.opening, { headline: 'No contributions. Not one.', body: 'Either very relaxed or very careful.', basis: 'exact' });
    const rest = story(makeDataset({ authoredPrs: [makePr({}), makePr({})], commits: [] }));
    assert.equal(rest.opening.headline, '2 pull requests found.');
    assert.equal(rest.opening.body, 'GitHub kept the calendar to itself. We carried on without it.');
    assert.equal(rest.opening.basis, 'sample');
    assert.equal(story(makeDataset()).opening.headline, 'No calendar this time.', 'no zero claims');
  });
});

// ------------------------------------------------------------------- alibi

describe('alibi', () => {
  const gap = (g: number, back = 3) => cal((_, i) => (i >= 100 && i < 100 + g ? 0 : i === 100 + g ? back : 2));

  test('silence: 10+ zero days strictly between two active days', () => {
    const s = story(gap(10));
    const b = beat(s, 'silence')!;
    assert.equal(b.headline, '10 days of silence.');
    assert.equal(b.body, `${'Mar 31'} to ${'Apr 9'}. Then 3 contributions on the first day back. No notes.`);
    assert.deepEqual(b.mark, { from: DATES[100], to: DATES[109] });
    assert.equal(b.basis, 'exact');
    assert.equal(has(story(gap(9)), 'silence'), false);
    assert.equal(beat(story(gap(11)), 'silence')!.headline, '11 days of silence.');
    assert.match(beat(story(gap(12, 1)), 'silence')!.body!, /Then 1 contribution on/);
    // a gap at the edge of the period is not between two active days
    assert.equal(has(story(cal((_, i) => (i < 40 ? 0 : 2))), 'silence'), false);
  });

  test('quiet-month: lowest full month at most 25% of the median full month', () => {
    // full months of 2/day: median 60 once July is replaced
    const july = (n: number) => cal((d) => (d.startsWith('2026-07') ? (d === '2026-07-01' ? n : 0) : 2));
    const at = beat(story(july(15)), 'quiet-month')!;
    assert.equal(at.headline, 'July: 15 contributions.');
    assert.equal(at.body, "We'll just leave that there.");
    assert.deepEqual(at.mark, { from: '2026-07-01', to: '2026-07-31' });
    assert.ok(has(story(july(14)), 'quiet-month'));
    assert.equal(has(story(july(16)), 'quiet-month'), false);
    assert.equal(beat(story(cal((d) => (d.startsWith('2026-07') ? 0 : 2))), 'quiet-month')!.headline, 'July: nothing.');
    assert.equal(beat(story(july(1)), 'quiet-month')!.headline, 'July: 1 contribution.');
  });

  test('quiet-month needs three full months', () => {
    // custom period Mar–May: three full months
    // months are cut to the period, as the fetch does
    const within = (p: Period) => {
      const ds = cal((d) => (d.startsWith('2026-04') ? (d === '2026-04-01' ? 5 : 0) : 3));
      return { ...ds, months: ds.months!.filter((m) => m.from >= p.from && m.to <= p.to) };
    };
    assert.ok(has(story(within(CUSTOM), [], customCtx), 'quiet-month'));
    const twoMonths: Period = { ...CUSTOM, label: 'Mar–Apr 2026', to: '2026-04-30', days: 61 };
    assert.equal(has(story(within(twoMonths), [], { ...customCtx, period: twoMonths }), 'quiet-month'), false);
  });

  test('weekend: N >= 100 with a weekend share of at most 5% or at least 35%', () => {
    // six weeks from Monday Dec 22: 30 weekdays, 12 weekend days, nothing after
    const span = DATES.slice(1, 43);
    const wd = span.filter((d) => !isWeekend(d));
    const we = span.filter(isWeekend);
    const split = (w: number, k: number) => {
      const m = new Map([...spread(w, wd), ...spread(k, we.slice(0, Math.min(k, we.length)))]);
      return cal((d) => m.get(d) ?? 0);
    };
    const low = beat(story(split(95, 5)), 'weekend')!;
    assert.equal(low.headline, '5% on weekends.');
    assert.equal(low.body, 'Whatever this was, it happened on a weekday.');
    assert.ok(has(story(split(96, 4)), 'weekend'));
    assert.equal(has(story(split(94, 6)), 'weekend'), false);
    const high = beat(story(split(65, 35)), 'weekend')!;
    assert.equal(high.headline, '35% on weekends.');
    assert.equal(high.body, 'Saturday has asked for overtime.');
    assert.ok(has(story(split(64, 36)), 'weekend'));
    assert.equal(has(story(split(66, 34)), 'weekend'), false);
  });

  test('streak: 7+ days in a row, only when no other alibi beat showed', () => {
    // runs of 6 separated by zero Saturdays; move one zero to lengthen a run
    const runs = (zeroAt: number) => cal((_, i) => (i === 13 ? (zeroAt === 13 ? 0 : 2) : i === zeroAt ? 0 : i % 7 === 6 ? 0 : 2));
    assert.equal(has(story(runs(13)), 'streak'), false, 'longest run 6');
    const at = beat(story(runs(14)), 'streak')!;
    assert.equal(at.headline, '7 days in a row.');
    assert.equal(at.body, 'Dec 28 to Jan 3. Nobody asked for that.');
    assert.equal(beat(story(runs(15)), 'streak')!.headline, '8 days in a row.');
    // silence shows, so the streak does not
    const both = cal((_, i) => (i >= 100 && i < 115 ? 0 : 2));
    assert.ok(has(story(both), 'silence'));
    assert.equal(has(story(both), 'streak'), false);
  });

  test('at most two full beats per act, in table order', () => {
    const ds = cal((d, i) => (d.startsWith('2026-07') ? 0 : i >= 100 && i < 115 ? 0 : isWeekend(d) ? 0 : 3));
    const alibi = story(ds).acts.find((a) => a.id === 'alibi')!;
    assert.deepEqual(alibi.beats.map((b) => b.id), ['silence', 'quiet-month']);
  });
});

// ------------------------------------------------------------------ flings

describe('flings', () => {
  const r = (n: string) => `${LOGIN}/${n}`;
  const withLeaders = (ls: Leader[], restricted = 0) => cal(FLAT, {}, { leaders: ls.map((l) => (l ? r(l) : null)), restricted });

  test('favourites: 3+ different monthly leaders', () => {
    const s = story(withLeaders(['a', 'b', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c', 'c']));
    const b = beat(s, 'favourites')!;
    assert.equal(b.headline, '3 favourite repos in 13 months.');
    assert.equal(b.body, 'None of them were told about the others.');
    assert.equal(has(story(withLeaders(['a', 'b', 'a', 'b', null, null, null, null, null, null, null, null, null])), 'favourites'), false);
    assert.equal(beat(story(withLeaders(['a', 'b', 'c', 'd'])), 'favourites')!.headline, '4 favourite repos in 4 months.');
  });

  test('favourites: a repo that led in separate runs was left and came back', () => {
    const body = (ls: Leader[]) => beat(story(withLeaders(ls)), 'favourites')!.body;
    assert.equal(body(['a', 'b', 'a', 'c']), `You left **${r('a')}** and came back once.`);
    assert.equal(body(['a', 'b', 'a', 'c', 'a']), `You left **${r('a')}** and came back twice.`);
    assert.equal(body(['a', 'b', 'a', 'c', 'a', 'b', 'a']), `You left **${r('a')}** and came back 3 times.`);
    assert.equal(body(['a', null, 'a', 'b', 'c']), 'None of them were told about the others.', 'an unnamed month is not leaving');
  });

  test('long-fling: one repo leads 3+ months in a row', () => {
    const b = beat(story(withLeaders(['a', 'a', 'a', 'b', 'c'])), 'long-fling')!;
    assert.equal(b.headline, '3 months with one repo.');
    assert.equal(b.body, `**${r('a')}**. At that point it is a relationship.`);
    assert.equal(has(story(withLeaders(['a', 'a', 'b', 'b', 'a', 'a'])), 'long-fling'), false);
    assert.equal(beat(story(withLeaders(['b', 'a', 'a', 'a', 'a'])), 'long-fling')!.headline, '4 months with one repo.');
  });

  test('monogamy: one repo leads every named month (3+); never alongside long-fling', () => {
    const s = story(withLeaders(['a', 'a', 'a', null]));
    assert.deepEqual(s.acts.find((a) => a.id === 'flings')!.beats.map((b) => b.id), ['monogamy']);
    assert.equal(beat(s, 'monogamy')!.headline, 'One repo, every month.');
    assert.equal(beat(s, 'monogamy')!.body, `**${r('a')}**. Loyal, or trapped.`);
    assert.equal(has(story(withLeaders(['a', 'a'])), 'monogamy'), false);
    assert.equal(has(story(withLeaders(['a', 'b', 'c'])), 'monogamy'), false, 'favourites showed');
  });

  test('privacy footnote when GitHub withheld repo names', () => {
    const s = story(withLeaders(['a', 'b', 'c'], 112));
    assert.equal(beat(s, 'favourites')!.footnote, "112 contributions went to repos GitHub won't name to us.");
    assert.equal(beat(story(withLeaders(['a', 'b', 'c'])), 'favourites')!.footnote, undefined);
  });

  test('privacy footnote appears once per act, on the first beat', () => {
    const s = story(withLeaders(['a', 'a', 'a', 'b', 'c'], 112));
    const beats = s.acts.find((a) => a.id === 'flings')!.beats;
    assert.deepEqual(beats.map((b) => b.id), ['favourites', 'long-fling']);
    assert.deepEqual(beats.map((b) => b.footnote), ["112 contributions went to repos GitHub won't name to us.", undefined]);
  });

  test('leaders are aliased under --gh-redact-private', () => {
    const secret = `${LOGIN}/secret-sauce`;
    const ds = cal(FLAT, { repos: [makeRepo({ name: secret, isPrivate: true })] }, { leaders: [secret, secret, secret] });
    ds.months![0].topRepos[0].isPrivate = true;
    const s = story(ds, [], { redactPrivate: true });
    assert.ok(!JSON.stringify(s).includes('secret-sauce'));
    assert.match(beat(s, 'monogamy')!.body!, /private-repo-\d+/);
    assert.match(s.months[0].topRepo!, /private-repo-\d+/);
  });
});

// ------------------------------------------------------------------ bender

describe('bender', () => {
  const peak = (n: number) => cal((_, i) => (i === 3 ? n : 2));

  test('peak-vs-month: the best day beats a full month; the largest month it beats', () => {
    const at = beat(story(peak(57)), 'peak-vs-month')!;
    assert.equal(at.headline, 'Dec 24: 57 contributions.');
    assert.equal(at.body, 'All of February: 56.');
    assert.deepEqual(at.mark, { from: '2025-12-24', to: '2025-12-24' });
    assert.equal(beat(story(peak(63)), 'peak-vs-month')!.body, 'All of January: 62.');
    assert.equal(has(story(peak(56)), 'peak-vs-month'), false, 'a tie does not beat');
  });

  test('peak-day: best day at least 3x the median active day, when peak-vs-month did not show', () => {
    const at = beat(story(peak(6)), 'peak-day')!;
    assert.equal(at.headline, 'Dec 24: 6 contributions.');
    assert.equal(at.body, 'A normal active day is 2.');
    assert.equal(has(story(peak(5)), 'peak-day'), false);
    assert.ok(has(story(peak(7)), 'peak-day'));
    assert.equal(has(story(peak(57)), 'peak-day'), false, 'peak-vs-month showed');
  });

  const prs = (opened: number[], merged?: number) =>
    cal(FLAT, {
      monthlyPrs: Array.from({ length: 13 }, (_, i) => ({ opened: opened[i] ?? 0, merged: 0 })),
      ...(merged !== undefined ? { counts: { prsOpened: 0, prsMerged: merged, prsClosedUnmerged: 0, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed: 0, pendingRequests: 0 } } : {}),
    });
  // months: 0 = Dec 2025 (partial), 1..11 = Jan..Nov, 12 = Dec 2026 (partial)
  const jump = (a: number, b: number) => prs([0, 0, 0, 0, a, b]);

  test('pr-jump: consecutive full months, later >= 20 and >= 5x max(1, earlier)', () => {
    const at = beat(story(jump(4, 20)), 'pr-jump')!;
    assert.equal(at.headline, 'April: 4 PRs. May: 20.');
    assert.equal(at.body, 'Somebody found the button.');
    assert.equal(has(story(jump(4, 19)), 'pr-jump'), false, 'under 20');
    assert.equal(has(story(jump(5, 24)), 'pr-jump'), false, 'under 5x');
    assert.ok(has(story(jump(5, 25)), 'pr-jump'));
    assert.equal(beat(story(jump(1, 21)), 'pr-jump')!.headline, 'April: 1 PR. May: 21.');
    assert.equal(beat(story(jump(0, 20)), 'pr-jump')!.headline, 'April: 0 PRs. May: 20.');
    const partial = prs([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 40]);
    assert.equal(has(story(partial), 'pr-jump'), false, 'a partial month does not count');
    const two = prs([0, 0, 0, 1, 20, 0, 1, 30]);
    assert.equal(beat(story(two), 'pr-jump')!.headline, 'June: 1 PR. July: 30.', 'the largest later month');
  });

  test('merge-rate: 50+ merged, when pr-jump did not show', () => {
    const at = beat(story(prs([], 50)), 'merge-rate')!;
    assert.equal(at.headline, '50 pull requests merged.');
    assert.equal(at.body, 'One every 7.3 days. The assembly line sends its regards.');
    assert.equal(has(story(prs([], 49)), 'merge-rate'), false);
    assert.ok(has(story(prs([], 51)), 'merge-rate'));
    assert.equal(beat(story(prs([], 400)), 'merge-rate')!.body, 'One every 21.9 hours. The assembly line sends its regards.');
    assert.equal(has(story(prs([0, 0, 0, 0, 2, 40], 400)), 'merge-rate'), false, 'pr-jump showed');
  });

  test('teaser: friday-merges, else force-pushes; no number, no receipts', () => {
    const t = (ids: GitHubShameId[]) => story(cal(FLAT), ids.map((id) => draft(id, '12 things'))).acts.find((a) => a.id === 'bender')?.beats.find((b) => b.kind === 'teaser');
    assert.equal(t(['friday-merges', 'force-pushes'])!.headline, 'About those Fridays. More on that later.');
    assert.equal(t(['friday-merges'])!.chargeId, 'friday-merges');
    const force = t(['force-pushes'])!;
    assert.equal(force.headline, 'History was altered. More on that later.');
    assert.equal(force.chargeId, 'force-pushes');
    assert.equal(force.body, undefined);
    assert.deepEqual(force.receipts, []);
    assert.equal(t(['typos']), undefined);
  });
});

// ------------------------------------------------------------- paper trail

describe('paper trail', () => {
  const words = (w: Partial<Record<'fix' | 'wip' | 'claude', number>>, total: number | null = 400) => cal(FLAT, { commitWords: w, coverage: coverage(true, total) });

  test('fix-word: 20+ commits and 5%+ of the commit total', () => {
    const at = beat(story(words({ fix: 20 })), 'fix-word')!;
    assert.equal(at.headline, '20 commits say "fix".');
    assert.equal(at.body, 'That is 5% of them, in your own words.');
    assert.equal(has(story(words({ fix: 19 })), 'fix-word'), false);
    assert.ok(has(story(words({ fix: 21 })), 'fix-word'));
    assert.equal(has(story(words({ fix: 20 }, 401)), 'fix-word'), false, '4.99%');
    assert.equal(has(story(words({ fix: 20 }, null)), 'fix-word'), false, 'unknown total');
  });

  test('wip-word: 10+ commits, when fix-word did not show', () => {
    const at = beat(story(words({ wip: 10 })), 'wip-word')!;
    assert.equal(at.headline, '10 commits say "wip".');
    assert.equal(at.body, 'Work, allegedly, in progress.');
    assert.equal(has(story(words({ wip: 9 })), 'wip-word'), false);
    assert.ok(has(story(words({ wip: 11 })), 'wip-word'));
    assert.equal(has(story(words({ fix: 40, wip: 30 })), 'wip-word'), false);
    assert.ok(has(story(words({ fix: 19, wip: 30 })), 'wip-word'));
  });

  const merged = (secs: number, over: Parameters<typeof makePr>[0] = {}) => {
    const createdAt = daysAgo(40);
    return makePr({ createdAt, mergedAt: new Date(Date.parse(createdAt) + secs * 1000).toISOString(), ...over });
  };

  test('blink-merge: your own non-bot PR merged under 60 seconds after opening', () => {
    const at = beat(story(cal(FLAT, { authoredPrs: [merged(59), merged(300)], coverage: coverage(true) })), 'blink-merge')!;
    assert.equal(at.headline, 'Merged 59 seconds after opening.');
    assert.equal(at.body, 'The review was a blink.');
    assert.equal(at.receipts.length, 1);
    assert.equal(at.basis, 'exact');
    assert.equal(has(story(cal(FLAT, { authoredPrs: [merged(60)] })), 'blink-merge'), false);
    assert.equal(beat(story(cal(FLAT, { authoredPrs: [merged(61), merged(1)] })), 'blink-merge')!.headline, 'Merged 1 second after opening.');
    assert.equal(beat(story(cal(FLAT, { authoredPrs: [merged(0.2)] })), 'blink-merge')!.headline, 'Merged in under a second.');
    assert.equal(has(story(cal(FLAT, { authoredPrs: [merged(5, { author: 'dependabot[bot]', authorIsBot: true })] })), 'blink-merge'), false);
    const sample = beat(story(cal(FLAT, { authoredPrs: [merged(20)], coverage: coverage(false) })), 'blink-merge')!;
    assert.equal(sample.basis, 'sample');
    assert.match(sample.footnote ?? '', /pull requests/);
  });

  test('teaser: ai-coauthor, else commit-crimes, else fix-spiral', () => {
    const t = (ids: GitHubShameId[]) => story(cal(FLAT), ids.map((id) => draft(id))).acts.find((a) => a.id === 'paper-trail')?.beats[0];
    assert.equal(t(['fix-spiral', 'commit-crimes', 'ai-coauthor'])!.headline, 'You had help. More on that later.');
    assert.equal(t(['fix-spiral', 'commit-crimes'])!.headline, 'The commit messages speak for themselves. We will read a few out later.');
    assert.equal(t(['fix-spiral'])!.headline, 'One fix led to another.');
  });
});

// ------------------------------------------------------------------ bodies

describe('bodies', () => {
  const repo = (days: number, over: Parameters<typeof makeRepo>[0] = {}) => makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(days), ...over });

  test('oldest-repo: owned, unarchived, non-fork, untouched for 2+ years', () => {
    const at = beat(story(cal(FLAT, { repos: [repo(730, { stars: 12 }), makeRepo({ pushedAt: daysAgo(800), isArchived: true })] })), 'oldest-repo')!;
    assert.equal(at.headline, 'Last push: December 2024.');
    assert.equal(at.body, `**${LOGIN}/relic** has 12 stars. They are still waiting.`);
    assert.equal(at.receipts.length, 1);
    assert.equal(has(story(cal(FLAT, { repos: [repo(729)] })), 'oldest-repo'), false);
    assert.ok(has(story(cal(FLAT, { repos: [repo(731)] })), 'oldest-repo'));
    assert.equal(beat(story(cal(FLAT, { repos: [repo(900, { stars: 1 })] })), 'oldest-repo')!.body, `**${LOGIN}/relic** has 1 star. It is still waiting.`);
    assert.equal(beat(story(cal(FLAT, { repos: [repo(900)] })), 'oldest-repo')!.body, `**${LOGIN}/relic**. Nobody has told it.`);
    const excluded = [repo(900, { isFork: true }), repo(900, { isArchived: true }), makeRepo({ name: 'acme/old', pushedAt: daysAgo(900) })];
    assert.equal(has(story(cal(FLAT, { repos: excluded })), 'oldest-repo'), false);
    const two = [repo(800, { name: `${LOGIN}/newer` }), repo(1200, { name: `${LOGIN}/older` })];
    assert.match(beat(story(cal(FLAT, { repos: two })), 'oldest-repo')!.body!, /older/);
  });

  const counts = (prsClosedUnmerged: number) => ({ prsOpened: 0, prsMerged: 0, prsClosedUnmerged, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed: 0, pendingRequests: 0 });

  test('closed-unmerged: 10+', () => {
    const at = beat(story(cal(FLAT, { counts: counts(10) })), 'closed-unmerged')!;
    assert.equal(at.headline, '10 pull requests closed without merging.');
    assert.equal(at.body, 'We never found the bodies.');
    assert.equal(has(story(cal(FLAT, { counts: counts(9) })), 'closed-unmerged'), false);
    assert.ok(has(story(cal(FLAT, { counts: counts(11) })), 'closed-unmerged'));
  });

  test('teaser: ignored-reviews, else stale-prs, else ghost-towns; an act of only a teaser stays', () => {
    const t = (ids: GitHubShameId[]) => story(cal(FLAT), ids.map((id) => draft(id))).acts.find((a) => a.id === 'bodies');
    assert.equal(t(['ghost-towns', 'stale-prs', 'ignored-reviews'])!.beats[0].headline, 'Some people are still waiting for a review.');
    assert.equal(t(['ghost-towns', 'stale-prs'])!.beats[0].headline, 'Some pull requests are still open. Technically.');
    assert.equal(t(['ghost-towns'])!.beats[0].headline, 'There are more where that came from.');
    assert.equal(t(['typos']), undefined, 'an act with no beats is dropped');
  });
});

// ------------------------------------------------------------ the whole act

describe('acts', () => {
  test('acts are numbered by position, in order; titles and intros by shape', () => {
    const s = story(cal(FLAT, { repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900) })] }, { leaders: ['a', 'b', 'c'].map((x) => `${LOGIN}/${x}`) }), [draft('friday-merges'), draft('ai-coauthor')]);
    assert.deepEqual(actIds(s), ['alibi', 'flings', 'bender', 'paper-trail', 'bodies']);
    assert.deepEqual(s.acts.map((a) => a.title), ['The Quiet Bits', 'Your Favourites', 'Peak You', 'In Writing', 'What You Left Behind']);
    assert.equal(s.acts[0].intro, 'First, the days nobody is asking about.');
    assert.equal(beat(s, 'streak')!.headline, '365 days in a row.');
    assert.equal(s.acts[1].intro, 'Every month had a favourite.');
    assert.equal(s.acts[2].intro, 'And then there were days like these.');
    assert.equal(s.acts[4].intro, 'Some of this predates the period. We are bringing it up anyway.');
  });

  test('late-surge intros; a custom period says "The period", not "The year"', () => {
    const surge = (d: string) => (d >= '2026-03-01' && d <= '2026-05-31' ? (d >= '2026-05-01' ? 5 : 1) : 0);
    const custom = story(cal(surge), [], customCtx);
    assert.equal(custom.shape, 'late-surge');
    const alibi = custom.acts.find((a) => a.id === 'alibi')!;
    assert.equal(alibi.intro, 'The period opened quietly.');
    assert.deepEqual(alibi.beats.map((b) => b.id), ['streak']);
    assert.ok(!JSON.stringify(custom).match(/[Yy]ear/));
    const rolling = story(cal((_, i) => (i >= 243 ? 3 : i % 3 === 0 ? 1 : 0)), [draft('force-pushes')]);
    assert.equal(rolling.shape, 'late-surge');
    assert.equal(rolling.acts.find((a) => a.id === 'alibi')!.intro, 'The year opened quietly.');
    assert.equal(rolling.acts.find((a) => a.id === 'bender')!.intro, 'Then something happened.');
  });

  test('early-burnout intros', () => {
    const s = story(cal((_, i) => (i < 122 ? 3 : i % 3 === 0 ? 1 : 0)), [draft('force-pushes')]);
    assert.equal(s.shape, 'early-burnout');
    assert.equal(s.acts.find((a) => a.id === 'bender')!.intro, 'It started strong.');
  });

  test('closing', () => {
    assert.equal(story(cal(FLAT)).closing, 'Nothing to roast. We checked twice.');
    assert.equal(story(cal(FLAT), [draft('typos')]).closing, 'Now for the roast. 1 offense follows.');
    assert.equal(story(cal(FLAT), [draft('typos'), draft('temper')]).closing, 'Now for the roast. 2 offenses follow.');
  });

  test('months: labels, PR counts or null, top repo', () => {
    const s = story(cal(FLAT, {}, { leaders: [`${LOGIN}/a`] }));
    assert.equal(s.months.length, 13);
    assert.deepEqual(s.months[0], { label: 'Dec 2025', from: '2025-12-21', to: '2025-12-31', full: false, contributions: 22, prsOpened: null, prsMerged: null, topRepo: `${LOGIN}/a` });
    assert.equal(s.months[1].full, true);
    assert.equal(s.months[1].topRepo, undefined);
    assert.deepEqual(story(makeDataset()).months, []);
  });
});

// ------------------------------------------------------ quiet and unknown

describe('quiet and unknown paths', () => {
  const quiet = (best: number, active = 40) => cal((_, i) => (i === 50 ? best : i % 9 === 0 && i / 9 < active - 1 ? 2 : 0));

  test('quiet: one quiet-year act, a wild night from 5, the count, then bodies', () => {
    const s = story(quiet(5), [], {});
    assert.equal(s.shape, 'quiet');
    assert.equal(s.acts[0].id, 'quiet-year');
    assert.equal(s.acts[0].title, 'The Quiet Year');
    assert.equal(s.acts[0].intro, 'You kept a low profile.');
    const day = beat(s, 'quiet-day')!;
    assert.equal(day.headline, 'Feb 9: 5 contributions.');
    assert.equal(day.body, 'The wild night.');
    assert.equal(beat(s, 'quiet-count')!.headline, '40 active days out of 365.');
    assert.equal(beat(s, 'quiet-count')!.body, 'We respect it.');
    assert.equal(has(story(quiet(4)), 'quiet-day'), false);
    assert.ok(has(story(quiet(6)), 'quiet-day'));
    assert.deepEqual(actIds(s), ['quiet-year']);
    const withBodies = story(cal((_, i) => (i === 50 ? 5 : 0), { repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900) })] }));
    assert.deepEqual(actIds(withBodies), ['quiet-year', 'bodies']);
    assert.equal(beat(withBodies, 'quiet-count')!.headline, '1 active day out of 365.');
  });

  test('quiet: custom periods get The Quiet Period; nothing at all leaves only the opening', () => {
    const s = story(cal((d) => (d === '2026-04-10' ? 6 : 0)), [], customCtx);
    assert.equal(s.acts[0].title, 'The Quiet Period');
    assert.equal(beat(s, 'quiet-count')!.headline, '1 active day out of 92.');
    const none = story(cal(() => 0));
    assert.deepEqual(none.acts, []);
    assert.equal(none.opening.headline, 'No contributions. Not one.');
  });

  test('quiet never mocks: no low-volume words', () => {
    const text = JSON.stringify(story(quiet(5)).acts);
    assert.doesNotMatch(text, /only|just|barely|lazy|slack|nothing|little/i);
  });

  test('unknown: only beats whose inputs exist', () => {
    const createdAt = daysAgo(40);
    const ds = makeDataset({
      authoredPrs: [makePr({ createdAt, mergedAt: new Date(Date.parse(createdAt) + 12_000).toISOString() })],
      repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900) })],
      counts: { prsOpened: 0, prsMerged: 0, prsClosedUnmerged: 12, prsReviewed: 0, issuesOpened: 0, issuesNotPlanned: 0, ignoredClosed: 0, pendingRequests: 0 },
    });
    const s = story(ds, [draft('friday-merges'), draft('ghost-towns')]);
    assert.equal(s.shape, 'unknown');
    assert.deepEqual(actIds(s), ['bender', 'paper-trail', 'bodies']);
    assert.deepEqual(beats(s).map((b) => b.id), ['bender-teaser', 'blink-merge', 'oldest-repo', 'closed-unmerged', 'bodies-teaser']);
    assert.equal(s.acts[0].intro, 'And then there were days like these.');
  });
});

// -------------------------------------------------------- no double jokes

describe('no double jokes', () => {
  test('statNumbers takes the headline number of each stat; percentages stay percentages', () => {
    const n = statNumbers([{ stat: '1,204 force pushes' }, { stat: '71% mention Claude' }, { stat: '4 fixes in 41 min' }]);
    assert.deepEqual([...n], [1204, '71%', 4]);
    assert.equal(repeatsCharge([1204], n), true);
    assert.equal(repeatsCharge([71], n), false, 'a count is not a percentage');
    assert.equal(repeatsCharge(['71%'], n), true);
    assert.equal(repeatsCharge([41], n), false, 'units of a stat are not the charge');
    assert.equal(repeatsCharge([4], n), false, 'small counts collide by coincidence');
  });

  test('a full beat stating a charge stat number is skipped; the next beat in table order takes its place', () => {
    const gap15 = cal((_, i) => (i >= 100 && i < 115 ? 0 : 2));
    assert.ok(has(story(gap15), 'silence'));
    const s = story(gap15, [draft('force-pushes', '15 force pushes')]);
    assert.equal(has(s, 'silence'), false);
    assert.ok(has(s, 'streak'), 'silence did not show, so the streak may');
    const fix = cal(FLAT, { commitWords: { fix: 40, wip: 12 }, coverage: coverage(true, 400) });
    const blocked = story(fix, [draft('red-pr-rate', '10% red')]);
    assert.equal(has(blocked, 'fix-word'), false);
    assert.ok(has(blocked, 'wip-word'), 'fix-word did not show');
    // and in general: no full beat repeats a stat number of 10+
    for (const b of beats(blocked).filter((x) => x.kind === 'full')) assert.doesNotMatch(`${b.headline} ${b.body}`, /\b10%/);
  });

  test('teasers carry no number and no receipts', () => {
    const all: GitHubShameId[] = ['friday-merges', 'force-pushes', 'ai-coauthor', 'commit-crimes', 'fix-spiral', 'ignored-reviews', 'stale-prs', 'ghost-towns'];
    for (const ids of [all, ['force-pushes', 'fix-spiral', 'ghost-towns'] as GitHubShameId[]]) {
      const ts = beats(story(cal(FLAT), ids.map((id) => draft(id, '99 things')))).filter((b) => b.kind === 'teaser');
      assert.equal(ts.length, 3);
      for (const t of ts) {
        assert.doesNotMatch(t.headline, /\d/);
        assert.deepEqual(t.receipts, []);
        assert.ok(t.chargeId);
      }
    }
  });
});

// --------------------------------------------------------------- callbacks

describe('callbacks', () => {
  const halfYear = () => {
    const big = new Set(Array.from({ length: 60 }, (_, j) => Math.round((j * 365) / 60)));
    let small = 120;
    return cal((_, i) => (big.has(i) ? 2 : small-- > 0 ? 1 : 0), { repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900), stars: 4 })] });
  };
  const run = (ds: GitHubDataset, ids: GitHubShameId[]) => {
    const drafts = ids.map((id) => draft(id));
    const ctx = makeCtx(ds);
    const r = report(drafts);
    return buildCallbacks(ds, ctx, buildStory(ds, ctx, drafts, r), r);
  };

  test('in order, each only if its source was shown, at most three', () => {
    assert.deepEqual(run(halfYear(), ['cowboy-merge', 'ai-coauthor']), ['The other 305 days remain unexplained.', 'The cowboy rides alone.', 'Your co-author has declined to comment.']);
    assert.deepEqual(run(halfYear(), ['ai-coauthor']), ['The other 305 days remain unexplained.', 'Your co-author has declined to comment.', 'The stargazers are still waiting.']);
    assert.deepEqual(run(cal(FLAT), []), [], 'no half opening, no charges, no oldest repo');
    const noStars = cal(FLAT, { repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900) })] });
    assert.deepEqual(run(noStars, ['cowboy-merge']), ['The cowboy rides alone.']);
  });
});

test('deterministic: the same input gives the same story', () => {
  const ds = cal((d, i) => (i % 5 === 0 ? 0 : (i % 7) + 1), { repos: [makeRepo({ name: `${LOGIN}/relic`, pushedAt: daysAgo(900) })] }, { leaders: ['a', 'b', 'a', 'c'] });
  const a = JSON.stringify(story(ds, [draft('typos')]));
  const b = JSON.stringify(story(ds, [draft('typos')]));
  assert.equal(a, b);
  assert.ok(NOW && PERIOD && makeRepoRef);
});
