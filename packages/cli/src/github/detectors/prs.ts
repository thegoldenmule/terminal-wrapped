/**
 * PR detectors: cowboy-merge, merged-red, red-pr-rate, changes-requested, reverted, self-revert,
 * stale-prs, draft-forever, left-to-die, force-pushes, friday-merges.
 */
import { inRange } from '../range';
import type { DetectorContext, GhPullRequest, GhShameResult, GitHubDataset } from '../types';
import { daysBetween, fmt, fmtClock, fmtDuration, HOUR_MS, isBotPr, linesOf, ms, pct, plural, shortSha, subjectOf } from '../util';
import { makeItem, tier } from './common';

const BOT_LOGIN = /\[bot\]$|^(dependabot|renovate|github-actions)/i;
const RED = new Set(['FAILURE', 'ERROR']);
const same = (a: string | undefined, b: string) => !!a && a.toLowerCase() === b.toLowerCase();

function authoredInRange(ds: GitHubDataset, ctx: DetectorContext): GhPullRequest[] {
  return (ds.authoredPrs ?? []).filter((p) => inRange(p.createdAt, ctx));
}

const prReceipt = (ctx: DetectorContext, pr: GhPullRequest, metric: string, at?: string) =>
  ctx.receipt({ repo: pr.repo, suffix: `#${pr.number}`, title: pr.title, url: pr.url, at: at ?? pr.mergedAt ?? pr.createdAt, metric });

export function cowboyMerge(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const shared: GhPullRequest[] = [];
  let solo = 0;
  for (const pr of authoredInRange(ds, ctx)) {
    if (pr.state !== 'MERGED' || !same(pr.mergedBy, ctx.login)) continue;
    const witnessed = pr.reviews.some((r) => !same(r.author, ctx.login) && !BOT_LOGIN.test(r.author));
    if (witnessed) continue;
    if (same(pr.repo.owner, ctx.login)) solo++;
    else shared.push(pr);
  }
  if (!shared.length) return null;
  shared.sort((a, b) => (linesOf(b) ?? 0) - (linesOf(a) ?? 0));
  const soloNote = solo ? ` Plus **${fmt(solo)}** in your own repos, no witnesses.` : '';
  return makeItem({
    id: 'cowboy-merge',
    title: 'Cowboy Merger',
    stat: plural(shared.length, 'unreviewed self-merge'),
    summary: `You self-merged **${fmt(shared.length)}** PRs in shared repos without a single review. Yeehaw.${soloNote}`,
    count: shared.length,
    severity: tier(shared.length, 3, 10),
    receipts: shared.map((pr) => prReceipt(ctx, pr, `self-merged, 0 reviews${linesOf(pr) !== null ? ` · ${fmt(linesOf(pr)!)} lines` : ''}`)),
    facts: { n: shared.length, solo },
  });
}

export function mergedRed(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits = authoredInRange(ds, ctx).filter((p) => p.state === 'MERGED' && p.headCheckState && RED.has(p.headCheckState));
  if (!hits.length) return null;
  hits.sort((a, b) => (b.mergedAt ?? '').localeCompare(a.mergedAt ?? ''));
  return makeItem({
    id: 'merged-red',
    title: 'Merged on Red',
    stat: plural(hits.length, 'red merge'),
    summary: `**${fmt(hits.length)}** PRs merged with failing checks. CI is just a suggestion, right?`,
    count: hits.length,
    severity: tier(hits.length, 2, 5),
    receipts: hits.map((pr) => prReceipt(ctx, pr, `merged with checks ${pr.headCheckState!.toLowerCase()}`)),
    facts: { n: hits.length },
  });
}

export function redPrRate(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const prs = authoredInRange(ds, ctx);
  const deepStates = prs.flatMap((p) => p.commitCheckStates ?? []);
  let share: number;
  let n: number;
  let red: GhPullRequest[];
  let basis: string;
  if (ctx.deep && deepStates.length >= 10) {
    n = deepStates.length;
    const redCommits = deepStates.filter((s) => RED.has(s)).length;
    share = redCommits / n;
    red = prs.filter((p) => (p.commitCheckStates ?? []).some((s) => RED.has(s)));
    basis = `${fmt(redCommits)} of ${fmt(n)} pushed commits went red`;
  } else {
    const withState = prs.filter((p) => p.headCheckState);
    n = withState.length;
    red = withState.filter((p) => RED.has(p.headCheckState!));
    share = n ? red.length / n : 0;
    basis = `${fmt(red.length)} of ${fmt(n)} PRs ended red`;
  }
  if (n < 10 || share < 0.15) return null;
  const p = pct(share, 1);
  red.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return makeItem({
    id: 'red-pr-rate',
    title: 'CI Is a Suggestion',
    stat: `${p}% red`,
    summary: `**${p}%** red: ${basis}. The pipeline is not a vibe check.`,
    count: red.length,
    severity: tier(share, 0.25, 0.4),
    metric: { label: 'red rate', value: p, unit: '%' },
    receipts: red.map((pr) => prReceipt(ctx, pr, `checks ${(pr.headCheckState ?? 'FAILURE').toLowerCase()}`, pr.createdAt)),
    facts: { pct: p },
  });
}

/** Non-self CHANGES_REQUESTED reviews per authored PR (in range). */
export function changeRequestRounds(ds: GitHubDataset, ctx: DetectorContext): { pr: GhPullRequest; rounds: number }[] {
  return authoredInRange(ds, ctx)
    .map((pr) => ({ pr, rounds: pr.reviews.filter((r) => r.state === 'CHANGES_REQUESTED' && !same(r.author, ctx.login)).length }))
    .filter((x) => x.rounds > 0);
}

export function changesRequested(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const all = changeRequestRounds(ds, ctx);
  const hits = all.filter((x) => x.rounds >= 2).sort((a, b) => b.rounds - a.rounds);
  if (!hits.length) return null;
  const total = all.reduce((s, x) => s + x.rounds, 0);
  const max = hits[0].rounds;
  return makeItem({
    id: 'changes-requested',
    title: 'Back to the Drawing Board',
    stat: plural(hits.length, 'PR') + ' bounced',
    summary: `**${fmt(hits.length)}** of your PRs needed 2+ rounds of "changes requested" (**${fmt(total)}** rounds total). Record: **${fmt(max)}** rounds on one PR.`,
    count: hits.length,
    severity: tier(max, 3, 4),
    metric: { label: 'max rounds', value: max },
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `${x.rounds} rounds of changes requested`, x.pr.createdAt)),
    facts: { n: hits.length, total, max },
  });
}

export function reverted(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits: { pr: GhPullRequest; hours: number | null }[] = [];
  for (const pr of authoredInRange(ds, ctx)) {
    if (pr.state !== 'MERGED' || !pr.revertedBy?.length) continue;
    const hours = pr.revertedBy
      .map((r) => (r.mergedAt && pr.mergedAt ? (ms(r.mergedAt) - ms(pr.mergedAt)) / HOUR_MS : NaN))
      .filter((h) => Number.isFinite(h) && h >= 0);
    hits.push({ pr, hours: hours.length ? Math.min(...hours) : null });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (a.hours ?? 1e9) - (b.hours ?? 1e9));
  const fastest = hits[0].hours;
  return makeItem({
    id: 'reverted',
    title: 'Ctrl+Z Energy',
    stat: plural(hits.length, 'PR') + ' reverted',
    summary:
      `**${fmt(hits.length)}** of your merged PRs got reverted.` +
      (fastest !== null ? ` Fastest: **${fmtDuration(fastest * 3600)}** after merge.` : ''),
    count: hits.length,
    severity: hits.some((h) => h.hours !== null && h.hours <= 24) ? 3 : hits.length >= 2 ? 2 : 1,
    metric: fastest !== null ? { label: 'fastest revert', value: Math.round(fastest * 10) / 10, unit: 'hours' } : undefined,
    receipts: hits.map((h) =>
      prReceipt(ctx, h.pr, h.hours !== null ? `reverted ${fmtDuration(h.hours * 3600)} after merge` : 'reverted', h.pr.mergedAt),
    ),
    facts: { n: hits.length, hours: fastest !== null ? fmtDuration(fastest * 3600) : '' },
  });
}

const REVERT_MSG = /^Revert "|This reverts commit [0-9a-f]{7,}/m;

export function selfRevert(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const commits = (ds.commits ?? []).filter((c) => inRange(c.authoredAt, ctx) && REVERT_MSG.test(c.message));
  const prs = ds.counts?.revertPrs ?? 0;
  const count = commits.length + prs;
  if (!count) return null;
  const parts: string[] = [];
  if (commits.length) parts.push(`**${fmt(commits.length)}** revert commits`);
  if (prs) parts.push(`**${fmt(prs)}** PRs with "revert" in the title`);
  return makeItem({
    id: 'self-revert',
    title: 'Undo, Undo, Undo',
    stat: plural(count, 'self-revert'),
    summary: `${parts.join(' and ')}. Measure twice, push once.`,
    count,
    severity: tier(count, 3, 10),
    receipts: commits.map((c) =>
      ctx.receipt({ repo: c.repo, suffix: `@${shortSha(c.sha)}`, title: subjectOf(c.message), url: c.url, at: c.authoredAt, metric: 'reverted own work' }),
    ),
    facts: { n: count },
  });
}

export function stalePrs(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits = (ds.openAuthoredPrs ?? [])
    .filter((p) => p.state === 'OPEN' && !p.isDraft)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, ctx.now) }))
    .filter((x) => x.days >= 30)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  const oldest = hits[0].days;
  return makeItem({
    id: 'stale-prs',
    title: 'PR Graveyard',
    stat: plural(hits.length, 'PR') + ' rotting',
    summary: `**${fmt(hits.length)}** of your PRs ${hits.length === 1 ? 'is' : 'are'} rotting open. The oldest turns **${fmt(oldest)} days** old today.`,
    count: hits.length,
    severity: oldest >= 365 ? 3 : oldest >= 90 ? 2 : 1,
    metric: { label: 'oldest open PR', value: Math.round(oldest), unit: 'days' },
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `open ${fmt(x.days)} days`, x.pr.createdAt)),
    facts: { n: hits.length, days: fmt(oldest) },
  });
}

export function draftForever(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits = (ds.openAuthoredPrs ?? [])
    .filter((p) => p.state === 'OPEN' && p.isDraft)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, ctx.now) }))
    .filter((x) => x.days >= 60)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  const oldest = hits[0].days;
  return makeItem({
    id: 'draft-forever',
    title: 'Eternal Drafts',
    stat: plural(hits.length, 'forever draft'),
    summary: `**${fmt(hits.length)}** draft PRs older than two months. The oldest has been "almost ready" for **${fmt(oldest)} days**.`,
    count: hits.length,
    severity: oldest >= 365 ? 3 : hits.length >= 3 ? 2 : 1,
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `draft for ${fmt(x.days)} days`, x.pr.createdAt)),
    facts: { n: hits.length, days: fmt(oldest) },
  });
}

export function leftToDie(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits = authoredInRange(ds, ctx)
    .filter((p) => p.state === 'CLOSED' && p.closedAt)
    .map((pr) => ({ pr, days: daysBetween(pr.createdAt, pr.closedAt!) }))
    .filter((x) => x.days >= 30)
    .sort((a, b) => b.days - a.days);
  if (!hits.length) return null;
  return makeItem({
    id: 'left-to-die',
    title: 'Left to Die',
    stat: plural(hits.length, 'PR') + ' abandoned',
    summary: `**${fmt(hits.length)}** PRs lingered for a month or more and then quietly closed, unmerged. The longest suffered **${fmt(hits[0].days)} days**.`,
    count: hits.length,
    severity: tier(hits.length, 5, 10),
    receipts: hits.map((x) => prReceipt(ctx, x.pr, `closed unmerged after ${fmt(x.days)} days`, x.pr.closedAt)),
    facts: { n: hits.length },
  });
}

export function forcePushes(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const prs = authoredInRange(ds, ctx).filter((p) => (p.forcePushes ?? 0) > 0).sort((a, b) => (b.forcePushes ?? 0) - (a.forcePushes ?? 0));
  const fromPrs = prs.reduce((s, p) => s + (p.forcePushes ?? 0), 0);
  const fromShell = ds.shell?.forcePushes ?? 0;
  const total = fromPrs + fromShell;
  if (total < 10) return null;
  const receipts = prs.map((pr) => prReceipt(ctx, pr, `force-pushed ${fmt(pr.forcePushes!)}×`, pr.createdAt));
  if (fromShell) receipts.splice(Math.min(1, receipts.length), 0, ctx.receipt({ label: 'shell history', source: 'shell', metric: `git push --force ×${fmt(fromShell)}` }));
  return makeItem({
    id: 'force-pushes',
    title: 'Force Push Enthusiast',
    stat: plural(total, 'force push', 'force pushes'),
    summary: `**${fmt(total)}** force pushes${fromPrs && fromShell ? ` (**${fmt(fromPrs)}** on PRs, **${fmt(fromShell)}** from your terminal)` : ''}. History is whatever you say it is.`,
    count: total,
    severity: tier(total, 25, 50),
    receipts,
    facts: { n: total },
  });
}

export function fridayMerges(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hits = authoredInRange(ds, ctx)
    .filter((p) => p.state === 'MERGED' && p.mergedAt && !isBotPr(p))
    .map((pr) => ({ pr, d: new Date(pr.mergedAt!) }))
    .filter(({ d }) => (d.getDay() === 5 && d.getHours() >= 16) || d.getDay() === 0 || d.getDay() === 6)
    .sort((a, b) => b.d.getTime() - a.d.getTime());
  if (hits.length < 3) return null;
  return makeItem({
    id: 'friday-merges',
    title: 'Friday Deployer',
    stat: plural(hits.length, 'risky merge'),
    summary: `**${fmt(hits.length)}** merges on Friday afternoon or the weekend. Living dangerously.`,
    count: hits.length,
    severity: tier(hits.length, 7, 15),
    receipts: hits.map(({ pr, d }) => prReceipt(ctx, pr, `merged ${DAYS[d.getDay()]} ${fmtClock(d.getHours(), d.getMinutes())}`)),
    facts: { n: hits.length },
  });
}
