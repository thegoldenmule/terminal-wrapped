/** Review detectors: rubber-stamp, lgtm-huge, approved-then-reverted, bot-babysitter, ignored-reviews. */
import { LGTM_RE } from '../../analytics/text';
import { inRange } from '../range';
import type { DetectorContext, GhPullRequest, GhReview, ShameDraft, GitHubDataset } from '../types';
import { daysBetween, fmt, fmtDuration, HOUR_MS, isBotPr, linesOf, ms, myReviews, plural, reviewAnchor } from '../util';
import { basisOf, openBasis, makeItem, metricIf, onFile, tier } from './common';
import { chargeTitle } from './shareCopy';

const isEmptyOrLgtm = (body: string | undefined) => !body || !body.trim() || LGTM_RE.test(body.trim());

function myApprovals(pr: GhPullRequest, ctx: DetectorContext): GhReview[] {
  return myReviews(pr, ctx.login).filter((r) => r.state === 'APPROVED' && inRange(r.submittedAt, ctx));
}

/** Inline comments in any of your reviews, not only the approving one: then you did read it. */
const leftInlineComments = (pr: GhPullRequest, ctx: DetectorContext) => myReviews(pr, ctx.login).some((r) => r.inlineComments > 0);

export interface StampHit {
  pr: GhPullRequest;
  review: GhReview;
  lines: number;
  secs: number;
  lpm: number;
}

/** Approvals that were (almost certainly) not read. */
export function findRubberStamps(ds: GitHubDataset, ctx: DetectorContext): StampHit[] {
  const hits: StampHit[] = [];
  for (const pr of ds.reviewedPrs ?? []) {
    if (isBotPr(pr)) continue;
    const lines = linesOf(pr);
    if (lines === null || lines < 100 || leftInlineComments(pr, ctx)) continue;
    for (const r of myApprovals(pr, ctx)) {
      const anchor = reviewAnchor(pr, r, ctx.login);
      const secs = Math.max(0, (ms(r.submittedAt) - anchor) / 1000);
      if (!Number.isFinite(secs)) continue;
      const lpm = lines / Math.max(secs / 60, 0.25);
      if (r.inlineComments === 0 && isEmptyOrLgtm(r.body) && (lpm >= 200 || (lines >= 500 && secs <= 120))) {
        hits.push({ pr, review: r, lines, secs, lpm });
        break; // one per PR
      }
    }
  }
  return hits.sort((a, b) => b.lpm - a.lpm);
}

export function rubberStamp(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = findRubberStamps(ds, ctx);
  if (!hits.length) return null;
  const maxLines = Math.max(...hits.map((h) => h.lines));
  const top = hits[0];
  const b = basisOf(ds, ['reviews']);
  return makeItem({
    id: 'rubber-stamp',
    title: chargeTitle['rubber-stamp'],
    stat: plural(hits.length, 'rubber stamp'),
    summary: `**${fmt(hits.length)}** pull ${hits.length === 1 ? 'request' : 'requests'} approved faster than a person reads. Record${onFile(b)}: **${fmt(top.lines)} lines** in **${fmtDuration(top.secs)}**, or **${fmt(top.lpm)} lines a minute**. Zero comments. Speed-reading is clearly a gift.`,
    count: hits.length,
    severity: tier(maxLines, 500, 1000),
    ...b,
    metric: { label: 'fastest read', value: Math.round(top.lpm), unit: 'lines/min' },
    receipts: hits.map((h) =>
      ctx.receipt({
        repo: h.pr.repo,
        suffix: `#${h.pr.number}`,
        title: h.pr.title,
        url: h.review.url ?? h.pr.url,
        at: h.review.submittedAt,
        metric: `${fmt(h.lines)} lines in ${fmtDuration(h.secs)}`,
        quote: h.review.body,
      }),
    ),
    facts: { n: hits.length, lines: fmt(top.lines), secs: fmtDuration(top.secs) },
  });
}

export function lgtmHuge(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits: { pr: GhPullRequest; r: GhReview; lines: number }[] = [];
  for (const pr of ds.reviewedPrs ?? []) {
    if (isBotPr(pr)) continue;
    const lines = linesOf(pr) ?? 0;
    if (!(lines >= 1000 || (pr.changedFiles ?? 0) >= 40)) continue;
    const r = myApprovals(pr, ctx)[0];
    if (r && !leftInlineComments(pr, ctx)) hits.push({ pr, r, lines });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => b.lines - a.lines);
  const b = basisOf(ds, ['reviews']);
  return makeItem({
    id: 'lgtm-huge',
    title: chargeTitle['lgtm-huge'],
    stat: plural(hits.length, 'blind approval'),
    summary: `**${fmt(hits.length)}** ${hits.length === 1 ? 'approval' : 'approvals'} on diffs of 1,000+ lines or 40+ files, with **zero** inline comments. The largest${onFile(b)}: **${fmt(hits[0].lines)} lines**. It must have been perfect.`,
    count: hits.length,
    severity: tier(hits.length, 2, 5),
    ...b,
    metric: { label: 'biggest blind approval', value: hits[0].lines, unit: 'lines' },
    receipts: hits.map((h) =>
      ctx.receipt({
        repo: h.pr.repo,
        suffix: `#${h.pr.number}`,
        title: h.pr.title,
        url: h.r.url ?? h.pr.url,
        at: h.r.submittedAt,
        metric: `${fmt(h.lines)} lines · ${fmt(h.pr.changedFiles ?? 0)} files · 0 comments`,
        quote: h.r.body,
      }),
    ),
    facts: { n: hits.length, lines: fmt(hits[0].lines) },
  });
}

export function approvedThenReverted(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits: { pr: GhPullRequest; r: GhReview; hours: number | null }[] = [];
  for (const pr of ds.reviewedPrs ?? []) {
    if (pr.state !== 'MERGED' || !pr.revertedBy?.length) continue;
    const r = myApprovals(pr, ctx)[0];
    if (!r) continue;
    const rev = pr.revertedBy[0];
    const h = rev.mergedAt && pr.mergedAt ? (ms(rev.mergedAt) - ms(pr.mergedAt)) / HOUR_MS : null;
    hits.push({ pr, r, hours: h !== null && Number.isFinite(h) ? h : null });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => (a.hours ?? 1e9) - (b.hours ?? 1e9));
  return makeItem({
    id: 'approved-then-reverted',
    title: chargeTitle['approved-then-reverted'],
    stat: plural(hits.length, 'approval', 'approvals') + ' reverted',
    summary: `Your approval is on **${fmt(hits.length)}** pull ${hits.length === 1 ? 'request' : 'requests'} that ${hits.length === 1 ? 'was' : 'were'} later reverted. Great review. Very thorough.`,
    count: hits.length,
    severity: hits.length >= 3 ? 3 : 2,
    ...basisOf(ds, ['reviews']),
    receipts: hits.map((h) =>
      ctx.receipt({
        repo: h.pr.repo,
        suffix: `#${h.pr.number}`,
        title: h.pr.title,
        url: h.pr.url,
        at: h.r.submittedAt,
        metric: h.hours !== null ? `you approved; reverted ${fmtDuration(h.hours * 3600)} after merge` : 'you approved; later reverted',
      }),
    ),
    facts: { n: hits.length },
  });
}

export function botBabysitter(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits: { pr: GhPullRequest; r: GhReview }[] = [];
  for (const pr of ds.reviewedPrs ?? []) {
    if (!isBotPr(pr)) continue;
    const r = myApprovals(pr, ctx)[0];
    if (r) hits.push({ pr, r });
  }
  if (hits.length < 10) return null;
  hits.sort((a, b) => b.r.submittedAt.localeCompare(a.r.submittedAt));
  const bots = new Set(hits.map((h) => h.pr.author.replace(/\[bot\]$/, '')));
  return makeItem({
    id: 'bot-babysitter',
    title: chargeTitle['bot-babysitter'],
    stat: plural(hits.length, 'bot PR') + ' approved',
    summary: `You approved **${fmt(hits.length)}** PRs written by bots (${[...bots].slice(0, 3).map((b) => `**${b}**`).join(', ')}). The robots thank you for your service.`,
    count: hits.length,
    severity: 1,
    ...basisOf(ds, ['reviews']),
    receipts: hits.map((h) =>
      ctx.receipt({ repo: h.pr.repo, suffix: `#${h.pr.number}`, title: h.pr.title, url: h.pr.url, at: h.r.submittedAt, metric: `approved a ${h.pr.author} PR` }),
    ),
    facts: { n: hits.length },
  });
}

export function ignoredReviews(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const flagged: { pr: GhPullRequest; days: number; since: string }[] = [];
  for (const pr of ds.pendingReviewRequests ?? []) {
    if (pr.state !== 'OPEN' || pr.author.toLowerCase() === ctx.login.toLowerCase()) continue;
    const since = pr.reviewRequestedAt?.[ctx.login] ?? pr.createdAt;
    const days = daysBetween(since, ctx.now);
    if (days >= 7) flagged.push({ pr, days, since });
  }
  const closed = ds.counts?.ignoredClosed ?? 0;
  const b = openBasis(ds, 'pendingReviewRequests', 'review requests');
  // Without the count of closed ones, the number is only part of the story.
  const whole = ds.counts?.ignoredClosed !== undefined && ds.pendingReviewRequests !== null;
  const count = flagged.length + closed;
  if (!count) return null;
  flagged.sort((a, b) => b.days - a.days);
  const oldest = flagged[0]?.days ?? 0;
  const pendingTotal = Math.max(flagged.length, 0);
  const parts: string[] = [];
  if (pendingTotal) parts.push(`**${fmt(pendingTotal)}** review ${pendingTotal === 1 ? 'request is' : 'requests are'} still waiting on you, the oldest for **${fmt(oldest)} ${Math.round(oldest) === 1 ? 'day' : 'days'}**. It's fine. They're fine.`);
  if (closed) parts.push(`**${fmt(closed)}** ${closed === 1 ? 'PR was' : 'PRs were'} closed without the review ${closed === 1 ? 'it' : 'they'} asked you for. Low-maintenance teammates.`);
  return makeItem({
    id: 'ignored-reviews',
    title: chargeTitle['ignored-reviews'],
    stat: plural(count, 'review') + ' ignored',
    summary: parts.join(' '),
    count,
    severity: oldest >= 90 || closed >= 20 ? 3 : oldest >= 30 || closed >= 5 ? 2 : 1,
    metric: metricIf('longest wait', Math.round(oldest), 'days'),
    ...(whole ? b : { basis: 'sample' as const, footnote: ['GitHub did not answer everything about review requests.', b.footnote].filter(Boolean).join(' ') }),
    receipts: flagged.map((f) =>
      ctx.receipt({ repo: f.pr.repo, suffix: `#${f.pr.number}`, title: f.pr.title, url: f.pr.url, at: f.since, metric: `waiting ${fmt(f.days)} days` }),
    ),
    facts: { pending: pendingTotal, days: fmt(oldest), closed },
  });
}
