/**
 * Shipping + reviewing tiles, merge extremes, and who you review with.
 */

import type { GitHubStats } from '../../api/types';
import { formatNumber, formatPercent } from '../../lib/format';
import { MetricCard } from '../cards/MetricCard';
import { ReceiptItem } from '../shame/ReceiptItem';

export interface PrStatsPanelProps {
  github: GitHubStats;
  referenceDate: string;
  quotesWithheld: boolean;
}

/** 19.4 → "19h", 4.25 → "4.3h", ≥ 48h → "3d"; null → "—" */
function formatHours(h: number | null): string {
  if (h == null || !Number.isFinite(h)) return '—';
  if (h >= 48) return `${Math.round(h / 24)}d`;
  if (h < 10) return `${Math.round(h * 10) / 10}h`;
  return `${Math.round(h)}h`;
}

function PeopleList({ title, people }: { title: string; people: { login: string; count: number }[] }) {
  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-800/30 p-5">
      <h4 className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">{title}</h4>
      {people.length === 0 ? (
        <p className="mt-3 text-slate-400">—</p>
      ) : (
        <ol className="mt-3 space-y-2">
          {people.map((p) => {
            const bot = p.login.endsWith('[bot]');
            return (
              <li key={p.login} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 truncate font-mono text-slate-100" title={p.login}>
                  {p.login}
                  {bot && (
                    <>
                      {' '}
                      <span aria-hidden="true">🤖</span>
                      <span className="sr-only">(bot)</span>
                    </>
                  )}
                </span>
                <span className="mx-1 flex-1 border-b border-dotted border-slate-700" aria-hidden="true" />
                <span className="tabular-nums text-slate-300">{formatNumber(p.count)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function PrStatsPanel({ github, referenceDate, quotesWithheld }: PrStatsPanelProps) {
  const { totals, prs, reviews } = github;
  const extremes = [
    { caption: 'Fastest merge', receipt: prs.fastestMerge },
    { caption: 'Slowest merge', receipt: prs.slowestMerge },
    { caption: 'Biggest PR', receipt: prs.biggest },
  ].filter((e) => e.receipt != null);

  return (
    <div className="space-y-8">
      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-github-300">Shipping</h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <MetricCard label="PRs opened" value={totals.prsOpened} accentColor="github" countUp />
          <MetricCard label="PRs merged" value={totals.prsMerged} accentColor="github" countUp />
          <MetricCard label="Merge rate" value={prs.mergeRate == null ? '—' : formatPercent(prs.mergeRate)} accentColor="github" />
          <MetricCard
            label="Median time to merge"
            value={formatHours(prs.medianHoursToMerge)}
            subtitle={prs.avgHoursToMerge != null ? `avg ${formatHours(prs.avgHoursToMerge)}` : undefined}
            accentColor="github"
          />
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-github-300">Reviewing</h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <MetricCard label="Reviews given" value={totals.reviewsGiven} accentColor="github" countUp />
          <MetricCard label="Approvals" value={totals.approvals} accentColor="github" countUp />
          <MetricCard label="Changes requested" value={totals.changesRequestedGiven} accentColor="github" countUp />
          <MetricCard label="Median response" value={formatHours(reviews.medianResponseHours)} accentColor="github" />
        </div>
      </div>

      {extremes.length > 0 && (
        <div className={`grid gap-5 ${extremes.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {extremes.map((e) => (
            <ReceiptItem
              key={e.caption}
              receipt={e.receipt!}
              caption={e.caption}
              referenceDate={referenceDate}
              quotesWithheld={quotesWithheld}
            />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PeopleList title="You reviewed most" people={reviews.topAuthorsYouReviewed} />
        <PeopleList title="Reviewed you most" people={reviews.topReviewersOfYou} />
      </div>
    </div>
  );
}
