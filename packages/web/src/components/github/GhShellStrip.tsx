/**
 * "gh in your terminal": shell-history signals about gh usage.
 */

import type { GhShellSignals } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { CommandPill } from '../cards/CommandPill';
import { Panel } from '../cards/Panel';

export interface GhShellStripProps {
  signals: GhShellSignals;
}

interface Chip {
  key: string;
  value: number;
  text: string;
  extra?: string;
}

export function GhShellStrip({ signals }: GhShellStripProps) {
  const chips: Chip[] = [
    { key: 'admin', value: signals.adminMerges, text: 'admin merges' },
    { key: 'ci', value: signals.ciWatching, text: 'times watching CI' },
    {
      key: 'approvals',
      value: signals.terminalApprovals,
      text: 'approvals from the CLI',
      extra: signals.terminalLgtmApprovals > 0 ? `(${formatNumber(signals.terminalLgtmApprovals)} just 'lgtm')` : undefined,
    },
    { key: 'force', value: signals.forcePushes, text: 'force pushes' },
    { key: 'amends', value: signals.amends, text: 'amends' },
  ].filter((c) => c.value > 0);

  return (
    <Panel
      title="gh in your terminal"
      subtitle={`${formatNumber(signals.ghCommands)} gh commands in your shell history.`}
      source="github"
    >
      {signals.topSubcommands.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Top gh subcommands">
          {signals.topSubcommands.map((s) => (
            <li key={s.cmd}>
              <CommandPill command={s.cmd} count={s.count} />
            </li>
          ))}
        </ul>
      )}
      {chips.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {chips.map((c) => (
            <li
              key={c.key}
              className="rounded-full border border-github/40 bg-slate-900/60 px-3 py-1 text-sm text-slate-300"
            >
              <strong className="font-semibold text-github-300">{formatNumber(c.value)}</strong> {c.text}
              {c.extra && <span className="text-slate-400"> {c.extra}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
