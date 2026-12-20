/**
 * Data-quality notice under the GitHub chapter header (§6.3).
 * Warnings render in an amber Panel; `cached` / `redactedPrivate` are neutral chips.
 */

import type { ReactNode } from 'react';
import type { GitHubStats } from '../../api/types';
import { formatDateShort, humanizeId } from '../../lib/format';
import { Panel } from '../cards/Panel';

export interface GitHubDataNoticeProps {
  meta: GitHubStats['meta'];
}

export function GitHubDataNotice({ meta }: GitHubDataNoticeProps) {
  const lines: { key: string; node: ReactNode }[] = [];
  if (meta.partial) {
    lines.push({
      key: 'partial',
      node: (
        <>
          Partial data: we hit the API budget ({meta.apiCalls}/{meta.maxCalls} calls). Re-run with{' '}
          <code className="rounded bg-slate-900/70 px-1 font-mono text-amber-100">--gh-max-calls 120</code> for the full
          roast.
        </>
      ),
    });
  }
  if (meta.skipped.length > 0) {
    lines.push({ key: 'skipped', node: `Skipped: ${meta.skipped.map(humanizeId).join(', ')}.` });
  }
  meta.warnings.forEach((w, i) => lines.push({ key: `warning-${i}`, node: w }));
  if (meta.rangeClamped) {
    lines.push({
      key: 'clamped',
      node: `Range clamped to ${formatDateShort(meta.range.from)} – ${formatDateShort(meta.range.to)}.`,
    });
  }

  const chips: string[] = [];
  if (meta.cached) chips.push('from cache');
  if (meta.redactedPrivate) chips.push('private repos redacted');

  if (lines.length === 0 && chips.length === 0) return null;

  const chipRow = chips.length > 0 && (
    <ul className={`flex flex-wrap gap-2 ${lines.length > 0 ? 'mt-3' : 'justify-center'}`} aria-label="Data notes">
      {chips.map((c) => (
        <li key={c} className="rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1 text-xs text-slate-300">
          {c}
        </li>
      ))}
    </ul>
  );

  if (lines.length === 0) return <div className="mx-auto max-w-2xl">{chipRow}</div>;

  return (
    <Panel tone="warning" className="mx-auto max-w-2xl text-left" source="github">
      <p className="sr-only">GitHub data notes</p>
      <ul className="space-y-1.5 text-sm text-amber-100">
        {lines.map((l) => (
          <li key={l.key} className="flex gap-2">
            <span aria-hidden="true">⚠️</span>
            <span>{l.node}</span>
          </li>
        ))}
      </ul>
      {chipRow}
    </Panel>
  );
}
