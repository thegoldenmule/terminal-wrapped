/** Repo detectors: ghost-towns, abandoned-new-repos. */
import { inRange } from '../range';
import type { DetectorContext, GhRepo, GhShameResult, GitHubDataset } from '../types';
import { daysBetween, fmt, plural } from '../util';
import { makeItem } from './common';

function ownedActive(ds: GitHubDataset, ctx: DetectorContext): GhRepo[] {
  const me = ctx.login.toLowerCase();
  return (ds.repos ?? []).filter((r) => !r.isFork && !r.isArchived && (r.name.split('/')[0] ?? '').toLowerCase() === me);
}

export function ghostTowns(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const aged = ownedActive(ds, ctx).map((r) => ({ r, days: daysBetween(r.pushedAt, ctx.now) }));
  const ghosts = aged.filter((x) => x.days >= 180).sort((a, b) => b.days - a.days);
  const dusty = aged.filter((x) => x.days >= 90 && x.days < 180).length;
  if (!ghosts.length) return null;
  const oldest = ghosts[0];
  const withIssues = ghosts.filter((g) => g.r.openIssues > 0).length;
  const starred = ghosts.filter((g) => g.r.stars > 0).length;
  let summary = `**${fmt(ghosts.length)}** of your repos haven't seen a push in 6+ months. **${ctx.repoName(oldest.r.name)}** last saw you **${fmt(oldest.days)}** days ago.`;
  if (withIssues) summary += ` **${fmt(withIssues)}** of them still have open issues waiting for you.`;
  else if (starred) summary += ` **${fmt(starred)}** of them have stargazers who still believe.`;
  if (dusty) summary += ` Another **${fmt(dusty)}** are gathering dust.`;
  return makeItem({
    id: 'ghost-towns',
    title: 'Mayor of Ghost Town',
    stat: plural(ghosts.length, 'ghost repo'),
    summary,
    count: ghosts.length,
    severity: oldest.days >= 365 ? 3 : 2,
    metric: { label: 'longest neglected', value: Math.round(oldest.days), unit: 'days' },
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
    facts: { n: ghosts.length, oldest: ctx.repoName(oldest.r.name), days: fmt(oldest.days), dusty },
  });
}

export function abandonedNewRepos(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const hits = ownedActive(ds, ctx)
    .filter((r) => inRange(r.createdAt, ctx))
    .map((r) => ({ r, active: daysBetween(r.createdAt, r.pushedAt), silent: daysBetween(r.pushedAt, ctx.now) }))
    .filter((x) => x.active <= 7 && x.silent >= 60)
    .sort((a, b) => a.active - b.active);
  if (!hits.length) return null;
  return makeItem({
    id: 'abandoned-new-repos',
    title: 'Weekend Projects',
    stat: plural(hits.length, 'repo') + ' abandoned in a week',
    summary: `**${fmt(hits.length)}** repos created and abandoned within a week this year. Big plans, short attention span.`,
    count: hits.length,
    severity: hits.length >= 10 ? 3 : hits.length >= 5 ? 2 : 1,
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
