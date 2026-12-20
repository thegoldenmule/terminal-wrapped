/**
 * Chapter: You and Claude. Composes every Claude section, gated per ui-design §2.2.
 */

import type { ClaudeStats, ShameItem, Stats } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { formatDateShort, formatNumber, pluralize } from '../../lib/format';
import { highlightsFor } from '../../lib/highlights';
import { CLAUDE_BESPOKE, findItem, withoutIds } from '../../lib/shame';
import { MetricCard } from '../cards/MetricCard';
import { Panel } from '../cards/Panel';
import { Chapter } from '../layout/Chapter';
import type { ChapterHeaderProps } from '../layout/ChapterHeader';
import { Section } from '../layout/Section';
import { FeatureCard } from '../shame/FeatureCard';
import { Graveyard, type Tombstone } from '../shame/Graveyard';
import { ShameGrid } from '../shame/ShameGrid';
import { AbsolutelyRight } from './AbsolutelyRight';
import { ClaudeRhythm } from './ClaudeRhythm';
import { ClaudeToolsSection } from './ClaudeToolsSection';
import { ModelShare } from './ModelShare';
import { PolitenessVerdict } from './PolitenessVerdict';
import { TemperSwears } from './TemperSwears';
import { TokenShelf } from './TokenShelf';
import { TriggerFinger } from './TriggerFinger';
import { TypoWall } from './TypoWall';

export interface ClaudeChapterProps {
  claude: ClaudeStats;
  stats: Stats;
  av: Availability;
  number: number;
}

export function ClaudeChapter({ claude, stats, av, number }: ClaudeChapterProps) {
  const { totals, tokens, models, embarrassing: emb, prompts } = claude;
  const referenceDate = av.referenceDate;
  const quotesWithheld = av.quotesWithheld;
  const items: ShameItem[] = claude.shame?.items ?? [];
  const hasPrompts = totals.prompts > 0;

  const header: ChapterHeaderProps | undefined = av.multi
    ? {
        source: 'claude',
        number,
        eyebrow: 'Claude Code',
        title: 'You and Claude',
        subtitle: hasPrompts
          ? `${formatNumber(totals.sessions)} ${pluralize(totals.sessions, 'session')}, ${formatNumber(totals.prompts)} ${pluralize(totals.prompts, 'prompt')}, and a complicated relationship.`
          : `${formatNumber(totals.sessions)} ${pluralize(totals.sessions, 'session')}. You mostly watched.`,
        stat: { value: tokens.total, format: 'compact', label: 'tokens burned' },
        headlines: highlightsFor(stats, 'claude').slice(0, 3),
      }
    : undefined;

  // --- gating (§2.2) -------------------------------------------------------
  const showTools =
    claude.topTools.length + claude.claudeTopShellCommands.length > 0 ||
    (hasPrompts &&
      (prompts.slashCommands.length > 0 ||
        prompts.shortest.length > 0 ||
        prompts.mostRepeated != null ||
        prompts.longestChars > 0 ||
        prompts.imagesPasted > 0 ||
        prompts.bashModeCommands > 0));

  const showRhythm =
    claude.activityByDay.length > 0 || claude.activityByHour.some((h) => h.count > 0) || claude.longestSession != null;

  const showPoliteness = hasPrompts && totals.prompts >= 20;
  const showGroveling = emb.groveling.absolutelyRight + emb.groveling.apologies > 0;
  const showTrigger = hasPrompts && emb.interruptions.count + emb.rejections.count > 0;
  const showRelationship = showPoliteness || showGroveling || showTrigger;

  const showTypos = hasPrompts && emb.typos.total > 0;

  const abandoned = emb.abandonedProjects;
  const showGraveyard = abandoned.projects.length > 0;
  const oneNightLine = !showGraveyard && abandoned.oneNightStands > 0;

  const otherItems = withoutIds(items, CLAUDE_BESPOKE);
  const showShame = otherItems.length > 0 || oneNightLine;

  const tombstones: Tombstone[] = abandoned.projects.map((p) => {
    const first = claude.topProjects.find((tp) => tp.name === p.name)?.firstActive;
    return {
      key: p.name,
      name: p.name,
      lifespan: `${first ? formatDateShort(first, referenceDate) : '?'} – ${formatDateShort(p.lastActive, referenceDate)}`,
      epitaph: `${formatNumber(p.sessions)} ${pluralize(p.sessions, 'session')}, ${formatNumber(p.prompts)} ${pluralize(p.prompts, 'prompt')}. Last seen ${formatNumber(p.daysSince)} days ago.`,
    };
  });

  const oneNightStands =
    abandoned.oneNightStands > 0 ? (
      <>
        + <strong className="font-semibold text-slate-50">{formatNumber(abandoned.oneNightStands)}</strong> one-night{' '}
        {pluralize(abandoned.oneNightStands, 'stand')} (one session, never again)
      </>
    ) : undefined;

  return (
    <Chapter id="chapter-claude" source="claude" header={header}>
      <Section id="claude-overview" title="The Damage" subtitle="Tokens, sessions, and the models that took the hits." source="claude">
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Sessions" value={totals.sessions} countUp accentColor="claude" />
            <MetricCard
              label="Prompts"
              value={totals.prompts}
              countUp
              accentColor="claude"
              subtitle={hasPrompts ? `avg ${formatNumber(prompts.avgWords)} words` : undefined}
            />
            <MetricCard
              label="Active Hours"
              value={totals.activeHours}
              countUp
              accentColor="claude"
              subtitle={`${formatNumber(totals.activeDays)} active ${pluralize(totals.activeDays, 'day')}`}
            />
            <MetricCard
              label="Projects"
              value={totals.projects}
              countUp
              accentColor="claude"
              subtitle={`${formatNumber(totals.subagentRuns)} subagent ${pluralize(totals.subagentRuns, 'run')}`}
            />
          </div>
          {(tokens.total > 0 || models.length > 0) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {tokens.total > 0 && (
                <Panel title="Token burn" source="claude" className={models.length > 0 ? 'lg:col-span-2' : 'lg:col-span-3'}>
                  <TokenShelf tokens={tokens} />
                </Panel>
              )}
              {models.length > 0 && (
                <Panel title="Models" source="claude" className={tokens.total > 0 ? '' : 'lg:col-span-3'}>
                  <ModelShare models={models} />
                </Panel>
              )}
            </div>
          )}
        </div>
      </Section>

      {showTools && (
        <Section id="claude-tools" title="Claude's To-Do List" subtitle="What it ran while you watched (or didn't)." source="claude">
          <ClaudeToolsSection claude={claude} />
        </Section>
      )}

      {showRhythm && (
        <Section id="claude-rhythm" title="When You Summon Claude" subtitle="Your on-call schedule for a language model." source="claude">
          <ClaudeRhythm claude={claude} referenceDate={referenceDate} />
        </Section>
      )}

      {showRelationship && (
        <Section id="claude-relationship" title="It's Complicated" subtitle="Manners, apologies, and the Esc key." source="claude">
          <div className="space-y-6">
            {showPoliteness && (
              <FeatureCard
                item={findItem(items, 'politeness')}
                fallbackTitle="Manners"
                source="claude"
                referenceDate={referenceDate}
                quotesWithheld={quotesWithheld}
              >
                <PolitenessVerdict politeness={emb.politeness} />
              </FeatureCard>
            )}
            {showGroveling && (
              <FeatureCard
                item={findItem(items, 'groveling')}
                fallbackTitle="Claude's Apologies"
                source="claude"
                referenceDate={referenceDate}
                quotesWithheld={quotesWithheld}
              >
                <AbsolutelyRight groveling={emb.groveling} />
              </FeatureCard>
            )}
            {showTrigger && (
              <FeatureCard
                item={findItem(items, 'interruptions')}
                fallbackTitle="Trigger Finger"
                source="claude"
                referenceDate={referenceDate}
                quotesWithheld={quotesWithheld}
              >
                <TriggerFinger interruptions={emb.interruptions} rejections={emb.rejections} referenceDate={referenceDate} />
              </FeatureCard>
            )}
          </div>
        </Section>
      )}

      {showTypos && (
        <Section id="claude-typos" title="Speling Bee" subtitle="Claude knew what you meant. Every single time." source="claude">
          <FeatureCard
            item={findItem(items, 'typos')}
            fallbackTitle="Speling Bee"
            source="claude"
            referenceDate={referenceDate}
            quotesWithheld={quotesWithheld}
          >
            <TypoWall typos={emb.typos} />
          </FeatureCard>
        </Section>
      )}

      {showGraveyard && (
        <Section id="claude-graveyard" title="The Graveyard" subtitle="Projects you started with Claude and never finished." source="claude">
          <FeatureCard
            item={findItem(items, 'abandonedProjects')}
            fallbackTitle="The Graveyard"
            source="claude"
            referenceDate={referenceDate}
            quotesWithheld={quotesWithheld}
          >
            <Graveyard tombstones={tombstones} source="claude" footer={oneNightStands} />
          </FeatureCard>
        </Section>
      )}

      {showShame && (
        <Section id="claude-shame" title="Other Offenses" subtitle="The rest of the rap sheet." source="claude">
          <div className="space-y-6">
            {otherItems.length > 0 && (
              <ShameGrid
                items={otherItems}
                referenceDate={referenceDate}
                quotesWithheld={quotesWithheld}
                childrenFor={(item) =>
                  item.id === 'temper' ? <TemperSwears temper={emb.temper} referenceDate={referenceDate} /> : null
                }
              />
            )}
            {oneNightLine && <p className="text-sm text-slate-400">{oneNightStands}</p>}
          </div>
        </Section>
      )}
    </Chapter>
  );
}
