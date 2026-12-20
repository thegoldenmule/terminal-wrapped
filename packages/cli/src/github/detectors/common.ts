/** Helpers for building detector results. */
import type { GitHubShameId, Receipt } from '../../analytics/models';
import type { GhShameResult } from '../types';

export const MAX_RECEIPTS = 5;

export interface ItemInput {
  id: GitHubShameId;
  title: string;
  stat: string;
  summary: string;
  count: number;
  severity: number;
  receipts: Receipt[];
  metric?: { label: string; value: number; unit?: string };
  facts?: Record<string, string | number>;
}

export function makeItem(i: ItemInput): GhShameResult {
  const sev = Math.max(1, Math.min(3, Math.round(i.severity))) as 1 | 2 | 3;
  const out: GhShameResult = {
    id: i.id,
    source: 'github',
    title: i.title,
    stat: i.stat,
    summary: i.summary,
    count: i.count,
    severity: sev,
    receipts: i.receipts.slice(0, MAX_RECEIPTS),
  };
  if (i.metric) out.metric = i.metric;
  if (i.facts) out.facts = i.facts;
  return out;
}

/** severity from thresholds: [t2, t3] -> 1 | 2 | 3 */
export function tier(value: number, t2: number, t3: number): 1 | 2 | 3 {
  return value >= t3 ? 3 : value >= t2 ? 2 : 1;
}
