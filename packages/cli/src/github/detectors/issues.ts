/** Issue detectors: rejected-issues, ghosted-issues. */
import { inRange } from '../range';
import type { DetectorContext, GhShameResult, GitHubDataset } from '../types';
import { daysBetween, fmt, plural } from '../util';
import { makeItem } from './common';

export function rejectedIssues(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const list = (ds.issues ?? []).filter(
    (i) => (i.stateReason === 'NOT_PLANNED' || i.stateReason === 'DUPLICATE') && (inRange(i.closedAt, ctx) || inRange(i.createdAt, ctx)),
  );
  const count = Math.max(list.length, ds.counts?.issuesNotPlanned ?? 0);
  if (!count) return null;
  const dupes = list.filter((i) => i.stateReason === 'DUPLICATE').length;
  return makeItem({
    id: 'rejected-issues',
    title: 'Not Planned',
    stat: plural(count, 'issue') + ' rejected',
    summary: `**${fmt(count)}** of your issues were closed as "not planned"${dupes ? ` or duplicates (**${fmt(dupes)}** already existed)` : ''}. Thanks for your feedback.`,
    count,
    severity: count >= 10 ? 3 : count >= 4 ? 2 : 1,
    receipts: list
      .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
      .map((i) =>
        ctx.receipt({
          repo: i.repo,
          suffix: `#${i.number}`,
          title: i.title,
          url: i.url,
          at: i.closedAt ?? i.createdAt,
          metric: i.stateReason === 'DUPLICATE' ? 'closed as duplicate' : 'closed as not planned',
        }),
      ),
    facts: { n: count },
  });
}

export function ghostedIssues(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const me = ctx.login.toLowerCase();
  const hits = (ds.issues ?? [])
    .filter((i) => i.state === 'OPEN' && daysBetween(i.createdAt, ctx.now) >= 30)
    .map((i) => {
      const others = i.comments.filter((c) => c.author.toLowerCase() !== me && c.createdAt > i.createdAt && !/\[bot\]$/i.test(c.author));
      const mine = i.comments.filter((c) => c.author.toLowerCase() === me);
      return { i, others: others.length, mine: mine.length, lastReply: others.map((c) => c.createdAt).sort().pop() };
    })
    .filter((x) => x.others >= 1 && x.mine === 0)
    .sort((a, b) => b.others - a.others);
  if (!hits.length) return null;
  return makeItem({
    id: 'ghosted-issues',
    title: 'Ghosted',
    stat: plural(hits.length, 'issue') + ' ghosted',
    summary: `You opened **${fmt(hits.length)}** issues, people replied, and you never came back. They replied. You didn't.`,
    count: hits.length,
    severity: hits.length >= 10 ? 3 : hits.length >= 5 ? 2 : 1,
    receipts: hits.map((x) =>
      ctx.receipt({
        repo: x.i.repo,
        suffix: `#${x.i.number}`,
        title: x.i.title,
        url: x.i.url,
        at: x.lastReply ?? x.i.createdAt,
        metric: `${plural(x.others, 'reply', 'replies')}, 0 from you · ${fmt(daysBetween(x.i.createdAt, ctx.now))} days`,
      }),
    ),
    facts: { n: hits.length },
  });
}
