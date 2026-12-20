/**
 * A collapsed line about how much of your GitHub was read: coverage, partial runs, clamped
 * ranges, cache and redaction. Open by default when the run was partial.
 */

import type { Coverage, GitHubStats } from '../../api/types';
import { formatNumber, pluralize } from '../../lib/format';

function coverageLine(noun: string, cov: Coverage): string {
  const months = cov.monthsTotal > 0 ? `, ${cov.monthsRead} of ${cov.monthsTotal} months` : '';
  if (cov.complete) return `${noun}: all ${formatNumber(cov.read)} read${months}.`;
  if (cov.total == null) return `${noun}: ${formatNumber(cov.read)} read; GitHub gave no reliable total${months}.`;
  return `${noun}: ${formatNumber(cov.read)} of ${formatNumber(cov.total)} read${months}.`;
}

export function DataNotice({ github }: { github: GitHubStats }) {
  const { meta } = github;
  const cov = meta.coverage;
  const lists: [string, Coverage][] = [
    ['Pull requests', cov.prs],
    ['Commits', cov.commits],
    ['Reviews', cov.reviews],
    ['Comments', cov.comments],
  ];
  const sampled = lists.some(([, c]) => !c.complete);
  const flags = [
    meta.partial ? 'partial' : '',
    sampled ? 'sampled' : '',
    meta.period.clamped ? 'last 365 days' : '',
    meta.cached ? 'cached' : '',
    meta.redactedPrivate ? 'private repos aliased' : '',
  ].filter(Boolean);

  return (
    <details open={meta.partial} className="group rounded-xl border border-line text-sm text-muted open:bg-panel">
      <summary className="focus-ring flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-4 py-3 marker:hidden hover:text-fg [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
          ▸
        </span>
        <span className="font-semibold text-fg">About this data</span>
        {flags.length > 0 && <span>· {flags.join(' · ')}</span>}
      </summary>
      <div className="space-y-3 px-4 pb-4 pl-9">
        {meta.partial && (
          <p className="text-fg">
            This run was cut short{meta.skipped.length > 0 ? `; skipped: ${meta.skipped.join(', ')}` : ''}. Numbers marked * come
            from what was read.
          </p>
        )}
        {meta.warnings.length > 0 && (
          <ul className="list-disc space-y-1 pl-4">
            {meta.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        <ul className="space-y-1">
          {lists.map(([noun, c]) => (
            <li key={noun}>{coverageLine(noun, c)}</li>
          ))}
        </ul>
        {meta.period.clamped && <p>The requested range was longer than a year, so only its last 365 days were read.</p>}
        {meta.source === 'rest' && <p>GitHub's GraphQL API was unavailable, so there is no calendar and no monthly data.</p>}
        {meta.redactedPrivate && <p>Private repo names are replaced with aliases.</p>}
        <p>
          {formatNumber(meta.apiCalls)} of {formatNumber(meta.maxCalls)} API {pluralize(meta.maxCalls, 'call')}
          {meta.cached ? ', served from the local cache' : ''}. Times are in {meta.timezone}.
        </p>
      </div>
    </details>
  );
}
