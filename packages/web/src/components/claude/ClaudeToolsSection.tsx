/**
 * Claude's To-Do List: tools it called, shell commands it ran, and how you prompt it.
 * Content only; ClaudeChapter wraps it in <Section id="claude-tools">.
 */

import type { ClaudeStats } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { CommandPill } from '../cards/CommandPill';
import { MetricCard } from '../cards/MetricCard';
import { Panel } from '../cards/Panel';
import { RankedBarList } from '../charts/RankedBarList';
import { QuoteText } from '../text/QuoteText';

export interface ClaudeToolsSectionProps {
  claude: ClaudeStats;
}

export function ClaudeToolsSection({ claude }: ClaudeToolsSectionProps) {
  const { topTools, claudeTopShellCommands, prompts, totals } = claude;
  const hasPrompts = totals.prompts > 0;
  const slash = hasPrompts ? prompts.slashCommands : [];
  const shortest = hasPrompts ? prompts.shortest : [];
  const repeated = hasPrompts ? prompts.mostRepeated : null;

  const trivia = hasPrompts
    ? [
        prompts.longestChars > 0 && (
          <MetricCard
            key="longest"
            label="Longest Prompt"
            value={prompts.longestChars}
            format={(n: number) => `${formatNumber(n)} chars`}
            countUp
            accentColor="claude"
            subtitle={`a wall of text, ${formatNumber(prompts.wallsOfText)} total`}
          />
        ),
        prompts.imagesPasted > 0 && (
          <MetricCard
            key="images"
            label="Images Pasted"
            value={prompts.imagesPasted}
            countUp
            accentColor="claude"
            subtitle="screenshots of errors, presumably"
          />
        ),
        prompts.bashModeCommands > 0 && (
          <MetricCard
            key="bang"
            label="! Bash Commands"
            value={prompts.bashModeCommands}
            countUp
            accentColor="claude"
            subtitle="typed with ! instead of asking"
          />
        ),
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-8">
      {(topTools.length > 0 || claudeTopShellCommands.length > 0) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {topTools.length > 0 && (
            <Panel title="Tools Claude reached for" source="claude">
              <RankedBarList items={topTools.map((t) => ({ label: t.name, count: t.count }))} source="claude" unit="calls" ariaLabel="Claude's most used tools" />
            </Panel>
          )}
          {claudeTopShellCommands.length > 0 && (
            <Panel title="Commands Claude ran for you" source="claude">
              <RankedBarList
                items={claudeTopShellCommands.map((c) => ({ label: c.name, count: c.count }))}
                source="claude"
                ariaLabel="Shell commands Claude ran for you"
              />
            </Panel>
          )}
        </div>
      )}

      {(slash.length > 0 || shortest.length > 0 || repeated) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {slash.length > 0 && (
            <Panel title="Slash commands" subtitle="Your favorite ways to boss Claude around.">
              <ul className="flex flex-wrap gap-2">
                {slash.map((s) => (
                  <li key={s.name}>
                    <CommandPill command={s.name} count={s.count} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {shortest.length > 0 && (
            <Panel title="Your most eloquent prompts" subtitle="Shakespeare could never.">
              <ul className="flex flex-wrap gap-2">
                {shortest.map((s, i) => (
                  <li key={`${s.text}-${i}`}>
                    <CommandPill command={s.text} count={s.count} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {repeated && (
            <Panel title="Your catchphrase" subtitle="The prompt you typed most." className={slash.length > 0 && shortest.length > 0 ? 'md:col-span-2' : ''}>
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <QuoteText text={repeated.text} className="text-xl text-slate-100 md:text-2xl break-words" />
                <span className="text-lg font-black tabular-nums text-claude-300">×{formatNumber(repeated.count)}</span>
              </p>
            </Panel>
          )}
        </div>
      )}

      {trivia.length > 0 && <div className="grid grid-cols-1 gap-6 md:grid-cols-3">{trivia}</div>}
    </div>
  );
}
