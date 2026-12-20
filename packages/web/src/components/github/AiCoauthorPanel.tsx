/**
 * Share of analyzed commits with an AI Co-Authored-By trailer.
 * Wrapped by FeatureCard(`ai-coauthor`, fallback "Co-Authored-By: Robots") in GitHubChapter.
 */

import type { GitHubStats } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { PercentRing } from '../charts/PercentRing';
import { RichText } from '../text/RichText';

export interface AiCoauthorPanelProps {
  commits: GitHubStats['commits'];
  claudeHours?: number;
}

export function AiCoauthorPanel({ commits, claudeHours }: AiCoauthorPanelProps) {
  if (commits.analyzed <= 0) return null;
  const share = commits.aiCoauthored / commits.analyzed;
  const sampled = commits.analyzed < commits.total;

  return (
    <div className="my-4 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-10">
      <PercentRing
        value={share}
        label="co-written with AI"
        sublabel={`${formatNumber(commits.aiCoauthored)} of ${formatNumber(commits.analyzed)} commits`}
        source="github"
      />
      <div className="min-w-0 flex-1 space-y-3">
        {commits.aiCoauthors.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">Your co-authors</p>
            <ul className="mt-2 space-y-1.5">
              {commits.aiCoauthors.map((a) => (
                <li key={a.name} className="flex items-baseline gap-2 text-sm">
                  <span className="font-mono text-slate-100">{a.name}</span>
                  <span className="mx-1 flex-1 border-b border-dotted border-slate-700" aria-hidden="true" />
                  <span className="tabular-nums text-slate-300">
                    {formatNumber(a.count)} {a.count === 1 ? 'commit' : 'commits'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {claudeHours != null && claudeHours > 0 && (
          <RichText
            as="p"
            className="text-sm text-slate-300"
            text={`…plus **${formatNumber(claudeHours)}** hours prompting Claude directly.`}
          />
        )}
        {sampled && (
          <p className="text-xs text-slate-400">
            Based on a sample of {formatNumber(commits.analyzed)} of {formatNumber(commits.total)} commits.
          </p>
        )}
      </div>
    </div>
  );
}
