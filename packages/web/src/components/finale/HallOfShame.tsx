/**
 * Finale: the combined meter, mini meters, wrong tally, cross-source callouts and the
 * ranked docket of ShameRow links. Does not repeat the cards.
 */

import { useId, useState } from 'react';
import type { CombinedShame, Stats } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { getCrossSourceCallouts } from '../../lib/crossSource';
import { SOURCE_STYLES } from '../../lib/styles';
import { Panel } from '../cards/Panel';
import { Section } from '../layout/Section';
import { ConfettiBurst } from '../motion/ConfettiBurst';
import { CrossSourceCallouts } from './CrossSourceCallouts';
import { ShameMeter } from './ShameMeter';
import { ShameRow } from './ShameRow';
import { WrongTally } from './WrongTally';

export interface HallOfShameProps {
  stats: Stats;
  av: Availability;
  combined: CombinedShame;
}

const TOP_N = 10;

export function HallOfShame({ stats, av, combined }: HallOfShameProps) {
  const [showAll, setShowAll] = useState(false);
  const listId = `${useId()}-docket`;

  if (combined.items.length === 0) {
    return (
      <Section id="shame" title="The Hall of Shame" subtitle="Every receipt, ranked. Exhibits A through Z.">
        <div className="relative">
          <Panel title="Clean Record" className="text-center">
            <p className="text-slate-300">Zero offenses. Either you're perfect or we need better detectors.</p>
          </Panel>
          <ConfettiBurst />
        </div>
      </Section>
    );
  }

  const minis = av.multi
    ? [
        av.claude && stats.claude?.shame && stats.claude.shame.items.length > 0
          ? { source: 'claude' as const, shame: stats.claude.shame }
          : null,
        av.github && stats.github?.shame && stats.github.shame.items.length > 0
          ? { source: 'github' as const, shame: stats.github.shame }
          : null,
      ].filter((m) => m != null)
    : [];
  const callouts = getCrossSourceCallouts(stats, av);
  const visible = showAll ? combined.items : combined.items.slice(0, TOP_N);
  const remaining = combined.items.length - visible.length;

  return (
    <Section id="shame" title="The Hall of Shame" subtitle="Every receipt, ranked. Exhibits A through Z.">
      <div className="space-y-10">
        <div className={`grid items-center gap-6 ${minis.length > 0 ? 'lg:grid-cols-[2fr_1fr]' : ''}`}>
          <ShameMeter score={combined.score} label={combined.scoreLabel} size="lg" />
          {minis.length > 0 && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              {minis.map((m) => (
                <ShameMeter
                  key={m.source}
                  score={m.shame.score}
                  label={m.shame.scoreLabel}
                  size="sm"
                  caption={SOURCE_STYLES[m.source].label}
                  source={m.source}
                />
              ))}
            </div>
          )}
        </div>

        <WrongTally tally={combined.wrongTally} av={av} />

        <CrossSourceCallouts callouts={callouts} />

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-shame-2">Top Offenses</h3>
          <ol id={listId} className="divide-y divide-slate-800 rounded-xl border border-slate-700/50 bg-slate-900/40">
            {visible.map((item, i) => (
              <ShameRow key={`${item.source}-${item.id}`} item={item} rank={i + 1} />
            ))}
          </ol>
          {remaining > 0 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                aria-expanded={showAll}
                aria-controls={listId}
                onClick={() => setShowAll(true)}
                className="rounded-full border border-slate-700 bg-slate-800/40 px-5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shame-3 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Show full docket ({remaining} more)
              </button>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
