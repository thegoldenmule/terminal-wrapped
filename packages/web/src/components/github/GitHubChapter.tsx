/**
 * Chapter: GitHub. Composition and gating per ui-design §2.3 / §5.8.
 * Every GITHUB_BESPOKE item renders exactly once here (finale anchors depend on it).
 */

import type { GitHubStats, Stats } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { formatDateShort, formatNumber } from '../../lib/format';
import { highlightsFor } from '../../lib/highlights';
import { findItem, GITHUB_BESPOKE, withoutIds } from '../../lib/shame';
import { Chapter } from '../layout/Chapter';
import { Section } from '../layout/Section';
import { FeatureCard } from '../shame/FeatureCard';
import { Graveyard, type Tombstone } from '../shame/Graveyard';
import { ShameCard } from '../shame/ShameCard';
import { ShameGrid } from '../shame/ShameGrid';
import { AiCoauthorPanel } from './AiCoauthorPanel';
import { CommitCrimeWall } from './CommitCrimeWall';
import { CommitWords } from './CommitWords';
import { GhShellStrip } from './GhShellStrip';
import { GitHubDataNotice } from './GitHubDataNotice';
import { GitHubOverview } from './GitHubOverview';
import { PrStatsPanel } from './PrStatsPanel';
import { RubberStampGauge } from './RubberStampGauge';

export interface GitHubChapterProps {
  github: GitHubStats;
  stats: Stats;
  av: Availability;
  number: number;
}

export function GitHubChapter({ github, stats, av, number }: GitHubChapterProps) {
  const { meta, totals, commits } = github;
  const items = github.shame?.items ?? [];
  const ref = av.referenceDate;
  const qw = av.quotesWithheld;

  const rubberStamp = findItem(items, 'rubber-stamp');
  const crimes = findItem(items, 'commit-crimes');
  const ghostTowns = findItem(items, 'ghost-towns');
  const aiItem = findItem(items, 'ai-coauthor');
  const stalePrs = findItem(items, 'stale-prs');
  const others = withoutIds(items, GITHUB_BESPOKE);

  const showNotice =
    meta.partial ||
    meta.skipped.length > 0 ||
    meta.warnings.length > 0 ||
    meta.rangeClamped ||
    meta.cached ||
    meta.redactedPrivate;
  const notice = showNotice ? <GitHubDataNotice meta={meta} /> : undefined;

  // #gh-prs
  const hasPrActivity = totals.prsOpened > 0 || totals.reviewsGiven > 0;
  const showPrs = hasPrActivity || rubberStamp != null;

  // #gh-commits
  const analyzed = commits.analyzed > 0;
  const showAi = aiItem != null || (analyzed && commits.aiCoauthored > 0);
  const showShellStrip = github.shell != null && github.shell.ghCommands > 0;
  // AiCoauthorPanel carries its own sample footnote; only repeat it here when that panel is absent.
  const sampled = analyzed && commits.analyzed < commits.total && !showAi;
  const showCommits = showAi || crimes != null || analyzed || showShellStrip;
  const claudeHours = av.claude ? stats.claude?.totals.activeHours : undefined;

  // #gh-graveyard
  const tombstones: Tombstone[] = (ghostTowns?.receipts ?? []).map((r, i) => ({
    key: `${r.label}-${i}`,
    name: r.label,
    epitaph: r.metric ?? '',
    lifespan: r.at ? `last push ${formatDateShort(r.at, ref)}` : undefined,
    href: r.url,
  }));
  const showGraveyard = ghostTowns != null || stalePrs != null;

  const header = av.multi
    ? {
        source: 'github' as const,
        number,
        eyebrow: 'GitHub',
        title: 'What GitHub Remembers',
        subtitle: `Public record. Timestamped. Forever. · @${meta.login}`,
        stat: { value: totals.contributions, format: 'number' as const, label: 'contributions' },
        headlines: highlightsFor(stats, 'github').slice(0, 3),
        notice,
      }
    : undefined;

  return (
    <Chapter id="chapter-github" source="github" header={header}>
      {!av.multi && notice && <div className="pt-8">{notice}</div>}

      <Section id="gh-overview" title="Contributions" subtitle="Green squares and where they came from." source="github">
        <GitHubOverview github={github} referenceDate={ref} />
      </Section>

      {showPrs && (
        <Section id="gh-prs" title="Pull Requests & Reviews" subtitle={'How fast you ship, and how fast you "read".'} source="github">
          <div className="space-y-8">
            {hasPrActivity && <PrStatsPanel github={github} referenceDate={ref} quotesWithheld={qw} />}
            {rubberStamp && (
              <ShameCard item={rubberStamp} variant="feature" referenceDate={ref} quotesWithheld={qw}>
                {rubberStamp.metric ? <RubberStampGauge item={rubberStamp} /> : undefined}
              </ShameCard>
            )}
          </div>
        </Section>
      )}

      {showCommits && (
        <Section id="gh-commits" title="Commit Log" subtitle="What you told git, and who helped you write it." source="github">
          <div className="space-y-8">
            {showAi && (
              <FeatureCard
                item={aiItem}
                fallbackTitle="Co-Authored-By: Robots"
                source="github"
                referenceDate={ref}
                quotesWithheld={qw}
              >
                {analyzed ? <AiCoauthorPanel commits={commits} claudeHours={claudeHours} /> : null}
              </FeatureCard>
            )}
            {crimes && (
              <ShameCard item={crimes} variant="feature" referenceDate={ref} quotesWithheld={qw}>
                <CommitCrimeWall item={crimes} quotesWithheld={qw} />
              </ShameCard>
            )}
            {analyzed && <CommitWords commits={commits} referenceDate={ref} quotesWithheld={qw} />}
            {showShellStrip && <GhShellStrip signals={github.shell!} />}
            {sampled && (
              <p className="text-xs text-slate-400">
                Based on a sample of {formatNumber(commits.analyzed)} of {formatNumber(commits.total)} commits.
              </p>
            )}
          </div>
        </Section>
      )}

      {showGraveyard && (
        <Section id="gh-graveyard" title="Ghost Towns" subtitle="Repos and PRs you left to rot." source="github">
          <div className="space-y-8">
            {ghostTowns && (
              <FeatureCard
                item={ghostTowns}
                fallbackTitle="Ghost Towns"
                source="github"
                referenceDate={ref}
                quotesWithheld={qw}
              >
                {tombstones.length > 0 ? <Graveyard tombstones={tombstones} source="github" /> : null}
              </FeatureCard>
            )}
            {stalePrs && <ShameCard item={stalePrs} referenceDate={ref} quotesWithheld={qw} />}
          </div>
        </Section>
      )}

      {others.length > 0 && (
        <Section id="gh-shame" title="Other Offenses" subtitle="The rest of the rap sheet." source="github">
          <ShameGrid items={others} referenceDate={ref} quotesWithheld={qw} />
        </Section>
      )}
    </Chapter>
  );
}
