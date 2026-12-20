/** Issue detectors: rejected-issues, ghosted-issues. */
import { inRange } from '../range';
import type { Basis } from '../../analytics/models';
import type { DetectorContext, ShameDraft, GitHubDataset } from '../types';
import { coverageNote, daysBetween, fmt, plural } from '../util';
import { makeItem } from './common';
import { chargeTitle } from './shareCopy';

/** The issue list has no window coverage: it is exact when GitHub reported no more issues than were read. */
function issueBasis(ds: GitHubDataset): { basis: Basis; footnote?: string } {
  const read = ds.issues?.length ?? 0;
  const total = ds.totalsReported?.issues;
  if (total === undefined || total <= read) return { basis: 'exact' };
  const footnote = coverageNote({ read, total, monthsRead: 0, monthsTotal: 0, complete: false }, 'issues');
  return footnote ? { basis: 'sample', footnote } : { basis: 'sample' };
}

export function rejectedIssues(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const list = (ds.issues ?? []).filter(
    (i) => (i.stateReason === 'NOT_PLANNED' || i.stateReason === 'DUPLICATE') && (inRange(i.closedAt, ctx) || inRange(i.createdAt, ctx)),
  );
  const exactCount = ds.counts?.issuesNotPlanned ?? 0;
  const count = Math.max(list.length, exactCount);
  if (!count) return null;
  // The search count is exact for the period; the list only adds duplicates it does not cover.
  const basis = exactCount >= list.length && ds.counts ? { basis: 'exact' as const } : issueBasis(ds);
  const dupes = list.filter((i) => i.stateReason === 'DUPLICATE').length;
  return makeItem({
    id: 'rejected-issues',
    title: chargeTitle['rejected-issues'],
    stat: plural(count, 'issue') + ' rejected',
    summary: `**${fmt(count)}** of your issues ${count === 1 ? 'was' : 'were'} closed as "not planned"${dupes ? ` or as duplicates (**${fmt(dupes)}** already existed)` : ''}. Thanks for your feedback.`,
    count,
    severity: count >= 10 ? 3 : count >= 4 ? 2 : 1,
    ...basis,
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

export function ghostedIssues(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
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
    title: chargeTitle['ghosted-issues'],
    stat: plural(hits.length, 'issue') + ' ghosted',
    summary: `**${fmt(hits.length)}** of your open issues got a reply from someone else, and none from you since. The thread is still open. So is the question.`,
    count: hits.length,
    severity: hits.length >= 10 ? 3 : hits.length >= 5 ? 2 : 1,
    ...issueBasis(ds),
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
