/** Repo detectors: ghost-towns, abandoned-new-repos. */
import { inRange, periodPhrase } from '../range';
import type { DetectorContext, GhRepo, ShameDraft, GitHubDataset } from '../types';
import { daysBetween, fmt, plural } from '../util';
import { makeItem, metricIf } from './common';
import { chargeTitle } from './shareCopy';

function ownedActive(ds: GitHubDataset, ctx: DetectorContext): GhRepo[] {
  const me = ctx.login.toLowerCase();
  return (ds.repos ?? []).filter((r) => !r.isFork && !r.isArchived && (r.name.split('/')[0] ?? '').toLowerCase() === me);
}

export function ghostTowns(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const aged = ownedActive(ds, ctx).map((r) => ({ r, days: daysBetween(r.pushedAt, ctx.now) }));
  const ghosts = aged.filter((x) => x.days >= 180).sort((a, b) => b.days - a.days);
  const dusty = aged.filter((x) => x.days >= 90 && x.days < 180).length;
  if (!ghosts.length) return null;
  const oldest = ghosts[0];
  const withIssues = ghosts.filter((g) => g.r.openIssues > 0).length;
  const starred = ghosts.filter((g) => g.r.stars > 0).length;
  const n = ghosts.length;
  // Repo pages left unread hold the oldest repos, so an incomplete list is a lower bound.
  const lead = ds.reposComplete ? `**${fmt(n)}**` : `At least **${fmt(n)}**`;
  let summary = `${lead} of your repos ${n === 1 ? 'has' : 'have'} had no push in six months or more. A thriving portfolio.`;
  if (withIssues) summary += ` **${fmt(withIssues)}** of them still ${withIssues === 1 ? 'has' : 'have'} open issues. Very patient issues.`;
  else if (starred) summary += ` **${fmt(starred)}** of them still ${starred === 1 ? 'has' : 'have'} stargazers. Bless them.`;
  if (dusty) summary += ` Another **${fmt(dusty)}** ${dusty === 1 ? 'is' : 'are'} gathering dust. Give it time.`;
  return makeItem({
    id: 'ghost-towns',
    title: chargeTitle['ghost-towns'],
    stat: plural(n, 'ghost repo'),
    summary,
    count: n,
    severity: oldest.days >= 365 ? 3 : 2,
    metric: metricIf('longest neglected', Math.round(oldest.days), 'days'),
    ...(ds.reposComplete ? { basis: 'exact' as const } : { basis: 'sample' as const, footnote: `From the ${plural(ds.repos?.length ?? 0, 'repo')} pushed to last.` }),
    receipts: ghosts.map((g) =>
      ctx.receipt({
        repo: g.r.name,
        title: g.r.description,
        url: g.r.url,
        at: g.r.pushedAt,
        metric: [`last push ${fmt(g.days)} days ago`, g.r.openIssues ? plural(g.r.openIssues, 'open issue') : '', g.r.stars ? `★${fmt(g.r.stars)}` : '']
          .filter(Boolean)
          .join(' · '),
      }),
    ),
    facts: { n, days: fmt(oldest.days), dusty },
  });
}

export function abandonedNewRepos(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const hits = ownedActive(ds, ctx)
    .filter((r) => inRange(r.createdAt, ctx))
    .map((r) => ({ r, active: daysBetween(r.createdAt, r.pushedAt), silent: daysBetween(r.pushedAt, ctx.now) }))
    .filter((x) => x.active <= 7 && x.silent >= 60)
    .sort((a, b) => a.active - b.active);
  if (!hits.length) return null;
  return makeItem({
    id: 'abandoned-new-repos',
    title: chargeTitle['abandoned-new-repos'],
    stat: plural(hits.length, 'repo') + ' abandoned in a week',
    summary: `**${fmt(hits.length)}** ${hits.length === 1 ? 'repo' : 'repos'} created ${periodPhrase(ctx.period)}, pushed to for a week at most, then left alone for two months or more. Big plans, short attention span.`,
    count: hits.length,
    severity: hits.length >= 10 ? 3 : hits.length >= 5 ? 2 : 1,
    basis: 'exact',
    receipts: hits.map((x) =>
      ctx.receipt({
        repo: x.r.name,
        title: x.r.description,
        url: x.r.url,
        at: x.r.createdAt,
        metric: `active ${fmt(Math.max(x.active, 0))} days, silent ${fmt(x.silent)} days`,
      }),
    ),
    facts: { n: hits.length },
  });
}
