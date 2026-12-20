/** Shell-history detectors (offline): admin-merges, terminal-approvals, ci-babysitter. */
import type { DetectorContext, GhShameResult, GitHubDataset } from '../types';
import { fmt, plural } from '../util';
import { makeItem, tier } from './common';

const shellReceipt = (ctx: DetectorContext, metric: string) => ctx.receipt({ label: 'shell history', source: 'shell', metric });

export function adminMerges(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const n = ds.shell?.adminMerges ?? 0;
  if (n < 1) return null;
  return makeItem({
    id: 'admin-merges',
    title: 'Admin Override',
    stat: plural(n, '--admin merge'),
    summary: `You ran **gh pr merge --admin** **${fmt(n)}** times. Branch protection is for other people.`,
    count: n,
    severity: tier(n, 3, 10),
    receipts: [shellReceipt(ctx, `gh pr merge --admin ×${fmt(n)}`)],
    facts: { n },
  });
}

export function terminalApprovals(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const n = ds.shell?.terminalApprovals ?? 0;
  const lgtm = ds.shell?.terminalLgtmApprovals ?? 0;
  if (n < 1) return null;
  return makeItem({
    id: 'terminal-approvals',
    title: 'Approved Without Looking',
    stat: plural(n, 'terminal approval'),
    summary:
      `**${fmt(n)}** PRs approved straight from the terminal with **gh pr review --approve**` +
      (lgtm ? `, **${fmt(lgtm)}** of them with nothing but an LGTM. The diff never stood a chance.` : '. Did you even open the diff?'),
    count: n,
    severity: lgtm >= 5 ? 3 : n >= 5 ? 2 : 1,
    receipts: [shellReceipt(ctx, `gh pr review --approve ×${fmt(n)}${lgtm ? ` (${fmt(lgtm)} LGTM)` : ''}`)],
    facts: { n, lgtm },
  });
}

export function ciBabysitter(ds: GitHubDataset, ctx: DetectorContext): GhShameResult | null {
  const n = ds.shell?.ciWatching ?? 0;
  if (n < 10) return null;
  return makeItem({
    id: 'ci-babysitter',
    title: 'CI Babysitter',
    stat: plural(n, 'CI watch', 'CI watches'),
    summary: `You watched or re-ran CI from the terminal **${fmt(n)}** times. A watched pipeline never passes.`,
    count: n,
    severity: tier(n, 30, 100),
    receipts: [shellReceipt(ctx, `gh run watch / rerun / pr checks --watch ×${fmt(n)}`)],
    facts: { n },
  });
}
