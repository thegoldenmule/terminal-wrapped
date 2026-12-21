/**
 * PR detectors: cowboy-merge, merged-red, red-pr-rate, changes-requested, reverted, self-revert,
 * stale-prs, draft-forever, left-to-die, force-pushes, friday-merges.
 */
import type { Basis } from '../../analytics/models';
import { mergedInRange, sameLogin, sharedRepos, unreviewedSelfMerges } from '../merges';
import { inRange } from '../range';
import type { DetectorContext, GhCommit, GhPullRequest, ShameDraft, GitHubDataset } from '../types';
import { daysBetween, fmt, fmtClock, fmtDuration, HOUR_MS, isBotPr, linesOf, ms, pct, plural, round1, shortSha, subjectOf } from '../util';
import { basisOf, makeItem, metricIf, onFile, openBasis, tier } from './common';
import { chargeTitle, NO_WITNESSES_TITLE } from './shareCopy';

const RED = new Set(['FAILURE', 'ERROR']);
function authoredInRange(ds: GitHubDataset, ctx: DetectorContext): GhPullRequest[] {
  return (ds.authoredPrs ?? []).filter((p) => inRange(p.createdAt, ctx));
}

const prReceipt = (ctx: DetectorContext, pr: GhPullRequest, metric: string, at?: string) =>
  ctx.receipt({ repo: pr.repo, suffix: `#${pr.number}`, title: pr.title, url: pr.url, at: at ?? pr.mergedAt ?? pr.createdAt, metric });

/** Basis for offenses about merges: the PR list, plus older PRs merged in the period. */
function mergeBasis(ds: GitHubDataset): { basis: Basis; footnote?: string } {
  const b = basisOf(ds, ['prs']);
  if (ds.carriedPrsComplete) return b;
  return { basis: 'sample', footnote: [b.footnote, 'Pull requests opened before the period were not all read.'].filter(Boolean).join(' ') };
}

export function cowboyMerge(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const unreviewed = unreviewedSelfMerges(ds, ctx);
  const byLines = (a: GhPullRequest, b: GhPullRequest) => (linesOf(b) ?? 0) - (linesOf(a) ?? 0);
  const receipt = (pr: GhPullRequest) =>
    prReceipt(ctx, pr, `self-merged, 0 reviews${linesOf(pr) !== null ? ` · ${fmt(linesOf(pr)!)} lines` : ''}`);
  const shared = sharedRepos(ds, ctx);
  const isShared = (pr: GhPullRequest) => shared.has(pr.repo.name.toLowerCase());
  const inShared = unreviewed.filter(isShared).sort(byLines);
  const { basis, footnote } = mergeBasis(ds);
  // Three in shared repos make a cowboy; the number shown is every unreviewed self-merge, wherever it was.
  if (inShared.length >= 3) {
    const elsewhere = unreviewed.filter((pr) => !isShared(pr)).sort(byLines);
    const n = unreviewed.length;
    // "Nobody else" is only said when every one of those repos was checked.
    const alone = elsewhere.every((pr) => ds.repoPeople?.[pr.repo.name.toLowerCase()] === false);
    const unsure = alone ? undefined : 'We could not tell whether anyone else works in some of these repos, so the split may be off.';
    const where = elsewhere.length
      ? `: **${fmt(inShared.length)}** in repos where other people work, **${fmt(elsewhere.length)}** where ${alone ? 'nobody else was around to object' : 'we saw nobody else'}.`
      : ', all in repos where other people work.';
    return makeItem({
      id: 'cowboy-merge',
      title: chargeTitle['cowboy-merge'],
      stat: plural(n, 'unreviewed self-merge'),
      summary: `**${fmt(n)}** pull requests merged by their own author with no review${where} Approved by you, merged by you, admired by you.`,
      count: n,
      // how bad it is still depends on the repos where someone could have been asked
      severity: tier(inShared.length, 5, 25),
      receipts: [...inShared, ...elsewhere].map(receipt),
      basis: alone ? basis : 'sample',
      footnote: [footnote, unsure].filter(Boolean).join(' ') || undefined,
      facts: { n, shared: inShared.length, solo: elsewhere.length },
    });
  }
  if (unreviewed.length < 10) return null;
  return makeItem({
    id: 'cowboy-merge',
    title: NO_WITNESSES_TITLE,
    stat: plural(unreviewed.length, 'unreviewed self-merge'),
    summary: `**${fmt(unreviewed.length)}** pull requests merged by their own author, with no review. Self-checkout, and not one unexpected item in the bagging area.`,
    count: unreviewed.length,
    severity: 1,
    receipts: [...unreviewed].sort(byLines).map(receipt),
    basis,
    footnote,
    facts: { n: unreviewed.length },
  });
}

export function mergedRed(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  // Red when merged, not red today: a check that failed later does not count, one rerun to green does.
  const merged = mergedInRange(ds, ctx);
  const hits = merged.filter((p) => (p.checksMovedAfterMerge ? p.redAtMerge === true : !!p.headCheckState && RED.has(p.headCheckState)));
  if (!hits.length) return null;
  const unknown = merged.filter((p) => p.checksMovedAfterMerge && p.redAtMerge === undefined).length;
  const b = mergeBasis(ds);
  hits.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? ''));
  return makeItem({
    id: 'merged-red',
    title: chargeTitle['merged-red'],
    stat: plural(hits.length, 'red merge'),
    summary: `**${fmt(hits.length)}** pull ${hits.length === 1 ? 'request' : 'requests'} merged while the checks were red. The pipeline said no. It was outvoted.`,
    count: hits.length,
    severity: tier(hits.length, 3, 10),
    receipts: hits.map((pr) => prReceipt(ctx, pr, 'merged with checks failing')),
    basis: unknown ? 'sample' : b.basis,
    footnote: [b.footnote, unknown ? `${plural(unknown, 'merge')} with checks that finished later could not be looked up.` : ''].filter(Boolean).join(' ') || undefined,
    facts: { n: hits.length },
  });
}

export function redPrRate(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const prs = authoredInRange(ds, ctx);
  const deepStates = prs.flatMap((p) => p.commitCheckStates ?? []);
  let share: number;
  let n: number;
  let red: GhPullRequest[];
  let detail: string;
  if (ctx.deep && deepStates.length >= 10) {
    n = deepStates.length;
    const redCommits = deepStates.filter((s) => RED.has(s)).length;
    share = redCommits / n;
    red = prs.filter((p) => (p.commitCheckStates ?? []).some((s) => RED.has(s)));
    detail = `${fmt(redCommits)} of ${fmt(n)} pushed commits went red`;
  } else {
    const withState = prs.filter((p) => p.headCheckState);
    n = withState.length;
    red = withState.filter((p) => RED.has(p.headCheckState!));
    share = n ? red.length / n : 0;
    detail = `${fmt(red.length)} of ${fmt(n)} pull requests ended red`;
  }
  if (n < 10 || share < 0.15) return null;
  const p = pct(share, 1);
  red.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return makeItem({
    id: 'red-pr-rate',
    title: chargeTitle['red-pr-rate'],
    stat: `${p}% red`,
    summary: `**${p}%** red: ${detail}. The pipeline is having a tough year too.`,
    count: red.length,
    severity: tier(share, 0.25, 0.4),
    metric: { label: 'red rate', value: p, unit: '%' },
    receipts: red.map((pr) => prReceipt(ctx, pr, `checks ${(pr.headCheckState ?? 'FAILURE').toLowerCase()}`, pr.createdAt)),
    ...basisOf(ds, ['prs']),
    facts: { pct: p },
  });
}

/** Non-self CHANGES_REQUESTED reviews per authored PR (in range). */
export function changeRequestRounds(ds: GitHubDataset, ctx: DetectorContext): { pr: GhPullRequest; rounds: number }[] {
  return authoredInRange(ds, ctx)
    .map((pr) => ({ pr, rounds: pr.reviews.filter((r) => r.state === 'CHANGES_REQUESTED' && !sameLogin(r.author, ctx.login)).length }))
    .filter((x) => x.rounds > 0);
}

export function changesRequested(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const all = changeRequestRounds(ds, ctx);
  const hits = all.filter((x) => x.rounds >= 2).sort((a, b) => b.rounds - a.rounds);
  if (!hits.length) return null;
  const total = all.reduce((s, x) => s + x.rounds, 0);
  const max = hits[0].rounds;
  const b = basisOf(ds, ['prs']);
  return makeItem({
    id: 'changes-requested',
    title: chargeTitle['changes-requested'],
    stat: plural(hits.length, 'PR') + ' bounced',
    summary: `**${fmt(hits.length)}** of your pull requests needed two or more rounds of "changes requested", **${fmt(total)}** rounds in all. Record${onFile(b)}: **${fmt(max)}** on one. Persistence is a virtue, apparently.`,
    count: hits.length,
    severity: tier(max, 3, 4),
    metric: { label: 'max rounds', value: max },
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `${x.rounds} rounds of changes requested`, x.pr.createdAt)),
    ...b,
    facts: { n: hits.length, total, max },
  });
}

export function reverted(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits: { pr: GhPullRequest; hours: number | null }[] = [];
  for (const pr of mergedInRange(ds, ctx)) {
    if (!pr.revertedBy?.length) continue;
    const hours = pr.revertedBy
      .map((r) => (r.mergedAt && pr.mergedAt ? (ms(r.mergedAt) - ms(pr.mergedAt)) / HOUR_MS : NaN))
      .filter((h) => Number.isFinite(h) && h >= 0);
    hits.push({ pr, hours: hours.length ? Math.min(...hours) : null });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (a.hours ?? 1e9) - (b.hours ?? 1e9));
  const fastest = hits[0].hours;
  const b = mergeBasis(ds);
  return makeItem({
    id: 'reverted',
    title: chargeTitle.reverted,
    stat: plural(hits.length, 'PR') + ' reverted',
    summary:
      `**${fmt(hits.length)}** of your merged pull requests ${hits.length === 1 ? 'was' : 'were'} reverted.` +
      (fastest !== null ? ` Fastest${onFile(b)}: **${fmtDuration(fastest * 3600)}** after merge. Efficient, in both directions.` : ' Shipped, then unshipped.'),
    count: hits.length,
    severity: hits.some((h) => h.hours !== null && h.hours <= 24) ? 3 : hits.length >= 2 ? 2 : 1,
    metric: fastest !== null ? metricIf('fastest revert', round1(fastest), 'hours') : undefined,
    receipts: hits.map((h) =>
      prReceipt(ctx, h.pr, h.hours !== null ? `reverted ${fmtDuration(h.hours * 3600)} after merge` : 'reverted', h.pr.mergedAt),
    ),
    ...b,
    facts: { n: hits.length, hours: fastest !== null ? fmtDuration(fastest * 3600) : '' },
  });
}

const REVERT_MSG = /^Revert "|This reverts commit [0-9a-f]{7,}/m;
const REVERT_TITLE = /^Revert "/;
const QUOTED = /^Revert "(.+)"$/;
const REVERTS_SHA = /This reverts commit ([0-9a-f]{7,40})/i;

/** Normalized title for deduping: lowercase, trimmed, no squash suffix " (#123)". */
const normTitle = (t: string) => t.trim().replace(/\s*\(#\d+\)$/, '').trim().toLowerCase();

interface RevertHit {
  key: string;
  at: string;
  /** the reverted title, if quoted */
  quoted?: string;
  sha?: string;
  commit?: GhCommit;
  pr?: GhPullRequest;
}

/** Revert commits and revert PRs in the period, deduped by title, newest first. */
export function findReverts(ds: GitHubDataset, ctx: DetectorContext): RevertHit[] {
  const byKey = new Map<string, RevertHit>();
  const add = (subject: string, body: string, at: string, extra: Pick<RevertHit, 'commit' | 'pr'>) => {
    const key = normTitle(subject);
    if (!key || byKey.has(key)) return;
    const q = QUOTED.exec(subject.trim().replace(/\s*\(#\d+\)$/, ''));
    const sha = REVERTS_SHA.exec(body)?.[1]?.toLowerCase();
    byKey.set(key, { key, at, quoted: q ? normTitle(q[1]) : undefined, sha, ...extra });
  };
  for (const c of ds.commits ?? []) {
    if (inRange(c.authoredAt, ctx) && REVERT_MSG.test(c.message)) add(subjectOf(c.message), c.message, c.authoredAt, { commit: c });
  }
  for (const pr of authoredInRange(ds, ctx)) {
    if (REVERT_TITLE.test(pr.title)) add(pr.title, '', pr.createdAt, { pr });
  }
  return [...byKey.values()].sort((a, b) => b.at.localeCompare(a.at));
}

/** Reverts whose quoted title or SHA matches one of your own PRs or commits (for the wrong tally). */
export function countSelfReverts(ds: GitHubDataset, ctx: DetectorContext): number {
  const titles = new Set<string>();
  for (const pr of [...(ds.authoredPrs ?? []), ...(ds.openAuthoredPrs ?? [])]) if (sameLogin(pr.author, ctx.login)) titles.add(normTitle(pr.title));
  for (const c of ds.commits ?? []) titles.add(normTitle(subjectOf(c.message)));
  const shas = (ds.commits ?? []).map((c) => c.sha.toLowerCase());
  return findReverts(ds, ctx).filter(
    (r) => (r.quoted !== undefined && titles.has(r.quoted)) || (r.sha !== undefined && shas.some((s) => s.startsWith(r.sha!))),
  ).length;
}

export function selfRevert(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = findReverts(ds, ctx);
  const count = hits.length;
  if (!count) return null;
  const lists: ('commits' | 'prs')[] = [];
  if (ds.commits) lists.push('commits');
  if (ds.authoredPrs) lists.push('prs');
  return makeItem({
    id: 'self-revert',
    title: chargeTitle['self-revert'],
    stat: plural(count, 'revert'),
    summary: `**${fmt(count)}** ${count === 1 ? 'revert' : 'reverts'} found. ${count === 1 ? 'It undoes' : 'Each one undoes'} something that was, at the time, finished.`,
    count,
    severity: tier(count, 3, 10),
    receipts: hits.map((h) =>
      h.commit
        ? ctx.receipt({ repo: h.commit.repo, suffix: `@${shortSha(h.commit.sha)}`, title: subjectOf(h.commit.message), url: h.commit.url, at: h.commit.authoredAt, metric: 'revert' })
        : prReceipt(ctx, h.pr!, 'revert', h.pr!.createdAt),
    ),
    ...basisOf(ds, lists),
    facts: { n: count },
  });
}

export function stalePrs(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = (ds.openAuthoredPrs ?? [])
    .filter((p) => p.state === 'OPEN' && !p.isDraft)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, ctx.now) }))
    .filter((x) => x.days >= 30)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  const oldest = hits[0].days;
  return makeItem({
    id: 'stale-prs',
    title: chargeTitle['stale-prs'],
    stat: plural(hits.length, 'PR') + ' rotting',
    summary: `**${fmt(hits.length)}** of your pull requests ${hits.length === 1 ? 'is' : 'are'} open and a month old or more. ${hits.length === 1 ? 'It turns' : 'The oldest turns'} **${fmt(oldest)} days** old today. Someone get it a cake.`,
    count: hits.length,
    severity: oldest >= 365 ? 3 : oldest >= 90 ? 2 : 1,
    metric: metricIf('oldest open PR', Math.round(oldest), 'days'),
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `open ${fmt(x.days)} days`, x.pr.createdAt)),
    ...openBasis(ds, 'openAuthoredPrs', 'pull requests'),
    facts: { n: hits.length, days: fmt(oldest) },
  });
}

export function draftForever(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = (ds.openAuthoredPrs ?? [])
    .filter((p) => p.state === 'OPEN' && p.isDraft)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, ctx.now) }))
    .filter((x) => x.days >= 60)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  const oldest = hits[0].days;
  return makeItem({
    id: 'draft-forever',
    title: chargeTitle['draft-forever'],
    stat: plural(hits.length, 'forever draft'),
    summary: `**${fmt(hits.length)}** draft pull ${hits.length === 1 ? 'request' : 'requests'} older than two months. ${hits.length === 1 ? 'It has' : 'The oldest has'} been "almost ready" for **${fmt(oldest)} days**. Any minute now.`,
    count: hits.length,
    severity: oldest >= 365 ? 3 : hits.length >= 3 ? 2 : 1,
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `draft for ${fmt(x.days)} days`, x.pr.createdAt)),
    ...openBasis(ds, 'openAuthoredPrs', 'pull requests'),
    facts: { n: hits.length, days: fmt(oldest) },
  });
}

export function leftToDie(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = authoredInRange(ds, ctx)
    .filter((p) => p.state === 'CLOSED' && p.closedAt)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, pr.closedAt!) }))
    .filter((x) => x.days >= 30)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  const b = basisOf(ds, ['prs']);
  return makeItem({
    id: 'left-to-die',
    title: chargeTitle['left-to-die'],
    stat: plural(hits.length, 'PR') + ' abandoned',
    summary: `**${fmt(hits.length)}** pull ${hits.length === 1 ? 'request' : 'requests'} lingered for a month or more, then closed unmerged. ${hits.length === 1 ? 'It' : `The longest${onFile(b)}`} lasted **${fmt(hits[0].days)} days**. Admirable, on its part.`,
    count: hits.length,
    severity: tier(hits.length, 5, 10),
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `closed unmerged after ${fmt(x.days)} days`, x.pr.closedAt)),
    ...b,
    facts: { n: hits.length },
  });
}

/** PR timeline data only. Shell force pushes add a receipt, never to the count. */
export function forcePushes(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const known = authoredInRange(ds, ctx).filter((p) => typeof p.forcePushes === 'number');
  const prs = known.filter((p) => p.forcePushes! > 0).sort((a, b) => b.forcePushes! - a.forcePushes!);
  const total = prs.reduce((s, p) => s + p.forcePushes!, 0);
  if (total < 10) return null;
  const receipts = prs.map((pr) => prReceipt(ctx, pr, `force-pushed ${fmt(pr.forcePushes!)}×`, pr.createdAt));
  const fromShell = ds.shell?.forcePushes ?? 0;
  if (fromShell > 0) {
    receipts.splice(Math.min(1, receipts.length), 0, ctx.receipt({ label: 'shell history', source: 'shell', metric: `git push --force ×${fmt(fromShell)}, dates unknown` }));
  }
  return makeItem({
    id: 'force-pushes',
    title: chargeTitle['force-pushes'],
    stat: plural(total, 'force push', 'force pushes'),
    summary: `**${fmt(total)}** force pushes across **${plural(prs.length, 'pull request')}**. History is a first draft.`,
    count: total,
    severity: tier(total, 50, 150),
    receipts,
    ...basisOf(ds, ['prs']),
    facts: { n: total, prs: prs.length },
  });
}

export function fridayMerges(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const own = mergedInRange(ds, ctx).filter((p) => p.mergedAt && !isBotPr(p));
  const hits = own
    .map((pr) => ({ pr, d: new Date(pr.mergedAt!) }))
    .filter(({ d }) => (d.getDay() === 5 && d.getHours() >= 16) || d.getDay() === 0 || d.getDay() === 6)
    .sort((a, b) => b.d.getTime() - a.d.getTime());
  if (hits.length < 3) return null;
  const share = hits.length / own.length;
  return makeItem({
    id: 'friday-merges',
    title: chargeTitle['friday-merges'],
    stat: plural(hits.length, 'risky merge'),
    summary: `**${fmt(hits.length)}** of your **${fmt(own.length)}** merged pull requests landed after 4 PM on a Friday or on a weekend, by your clock. Nothing says "have a great weekend" like a fresh merge.`,
    count: hits.length,
    severity: share >= 0.25 ? 3 : share >= 0.1 ? 2 : 1,
    metric: metricIf('share of merges', pct(share, 1), '%'),
    receipts: hits.map(({ pr, d }) => prReceipt(ctx, pr, `merged ${DAYS[d.getDay()]} ${fmtClock(d.getHours(), d.getMinutes())}`)),
    ...mergeBasis(ds),
    facts: { n: hits.length, own: own.length },
  });
}
