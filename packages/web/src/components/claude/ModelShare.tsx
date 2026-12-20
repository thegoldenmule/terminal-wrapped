/**
 * Which models took the hits.
 */

import type { ClaudeStats } from '../../api/types';
import { formatNumber, formatPercent } from '../../lib/format';
import { ShareBar } from '../charts/ShareBar';

export interface ModelShareProps {
  models: ClaudeStats['models'];
}

export function ModelShare({ models }: ModelShareProps) {
  if (models.length === 0) return null;
  const totalMessages = models.reduce((sum, m) => sum + (m.messages || 0), 0);
  const top = models.reduce((a, b) => (b.share > a.share ? b : a), models[0]);

  if (models.length === 1) {
    return (
      <p className="text-lg text-slate-300">
        <span className="text-3xl font-black text-claude-300">100%</span> <span className="font-semibold text-slate-50">{top.name}</span>
        {totalMessages > 0 && <span className="text-slate-400"> · {formatNumber(totalMessages)} messages</span>}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <ShareBar
        ariaLabel="Model share"
        segments={models.map((m) => ({ key: m.id || m.name, label: m.name, value: m.share }))}
      />
      <p className="text-sm text-slate-400">
        <strong className="font-semibold text-slate-50">{top.name}</strong> took {formatPercent(top.share)} of{' '}
        {formatNumber(totalMessages)} messages.
      </p>
    </div>
  );
}
