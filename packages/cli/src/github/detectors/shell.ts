/** Shell-history detectors (offline): admin-merges, terminal-approvals, ci-babysitter. */
import type { DetectorContext, ShameDraft, GitHubDataset } from '../types';
import { fmt, plural } from '../util';
import { makeItem, tier } from './common';
import { chargeTitle } from './shareCopy';

const shellReceipt = (ctx: DetectorContext, metric: string) => ctx.receipt({ label: 'shell history', source: 'shell', metric });

export function adminMerges(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const n = ds.shell?.adminMerges ?? 0;
  if (n < 1) return null;
  return makeItem({
    id: 'admin-merges',
    title: chargeTitle['admin-merges'],
    stat: plural(n, '--admin merge'),
    summary: `**gh pr merge --admin** appears **${n === 1 ? 'once' : `${fmt(n)} times`}** in your shell history. Branch protection applies to everyone. Almost.`,
    count: n,
    severity: tier(n, 3, 10),
    receipts: [shellReceipt(ctx, `gh pr merge --admin ×${fmt(n)}`)],
    basis: 'exact',
    facts: { n },
  });
}

export function terminalApprovals(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const n = ds.shell?.terminalApprovals ?? 0;
  const lgtm = ds.shell?.terminalLgtmApprovals ?? 0;
  if (n < 1) return null;
  return makeItem({
    id: 'terminal-approvals',
    title: chargeTitle['terminal-approvals'],
    stat: plural(n, 'terminal approval'),
    summary:
      `**gh pr review --approve** appears **${n === 1 ? 'once' : `${fmt(n)} times`}** in your shell history` +
      (lgtm ? `, **${fmt(lgtm)}** of them with no comment beyond an LGTM. Diffs are for browsers, apparently.` : '. Diffs are for browsers, apparently.'),
    count: n,
    severity: lgtm >= 5 ? 3 : n >= 5 ? 2 : 1,
    receipts: [shellReceipt(ctx, `gh pr review --approve ×${fmt(n)}${lgtm ? ` (${fmt(lgtm)} LGTM)` : ''}`)],
    basis: 'exact',
    facts: { n, lgtm },
  });
}

export function ciBabysitter(ds: GitHubDataset, ctx: DetectorContext): ShameDraft | null {
  const n = ds.shell?.ciWatching ?? 0;
  if (n < 10) return null;
  return makeItem({
    id: 'ci-babysitter',
    title: chargeTitle['ci-babysitter'],
    stat: plural(n, 'CI watch', 'CI watches'),
    summary: `CI was watched or re-run **${fmt(n)}** times in your shell history. It did not go faster. It never does.`,
    count: n,
    severity: tier(n, 30, 100),
    receipts: [shellReceipt(ctx, `gh run watch / rerun / pr checks --watch ×${fmt(n)}`)],
    basis: 'exact',
    facts: { n },
  });
}
