/** Shame score, labels and charge ranking. */
import { shareCopy } from '../github/detectors/shareCopy';
import type { ShameDraft } from '../github/types';
import type { ChargeTier, GitHubShameId, ShameItem } from './models';

/** Per-id weights; 1 when absent. */
export const SHAME_WEIGHTS: Partial<Record<GitHubShameId, number>> = {
  'rubber-stamp': 1.5,
  'merged-red': 1.5,
  reverted: 1.5,
  'ghost-towns': 1.5,
  temper: 1.5,
};

/** Curve constant: score = 100 × (1 − e^(−raw/SHAME_CURVE)). */
export const SHAME_CURVE = 100;

type Scored = Pick<ShameItem, 'id' | 'count' | 'severity'>;

/** Σ severity × log2(1+count) × weight(id) */
export function rawShame(items: Scored[]): number {
  let raw = 0;
  for (const item of items) {
    const count = Number.isFinite(item.count) && item.count > 0 ? item.count : 0;
    raw += item.severity * Math.log2(1 + count) * (SHAME_WEIGHTS[item.id] ?? 1);
  }
  return raw;
}

/** round(100 × (1 − e^(−raw/100))) */
export function computeShameScore(items: Scored[]): number {
  const raw = rawShame(items);
  if (!(raw > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round(100 * (1 - Math.exp(-raw / SHAME_CURVE)))));
}

/** <15 Squeaky Clean, <40 Mildly Chaotic, <70 Menace, else Legendary Disaster */
export function shameLabel(score: number): string {
  if (!(score >= 15)) return 'Squeaky Clean';
  if (score < 40) return 'Mildly Chaotic';
  if (score < 70) return 'Menace';
  return 'Legendary Disaster';
}

/** severity × log2(1 + count) × weight(id), to 1 dp. */
export function contributionOf(item: Scored): number {
  const count = Number.isFinite(item.count) && item.count > 0 ? item.count : 0;
  return Math.round(item.severity * Math.log2(1 + count) * (SHAME_WEIGHTS[item.id] ?? 1) * 10) / 10;
}

/** rank 1-3 = count (shown as "Felony"), 4-9 = charge, 10+ = misdemeanor */
export function tierOf(rank: number): ChargeTier {
  return rank <= 3 ? 'count' : rank <= 9 ? 'charge' : 'misdemeanor';
}

/** Sorts by contribution, severity, id; sets contribution, rank, tier and shareLine; strips `facts`. */
export function rankShame(drafts: ShameDraft[]): ShameItem[] {
  return drafts
    .map(({ facts: _facts, ...d }) => ({ ...d, contribution: contributionOf(d) }))
    .sort((a, b) => b.contribution - a.contribution || b.severity - a.severity || a.id.localeCompare(b.id))
    .map((d, i) => {
      const item: ShameItem = { ...d, shareLine: shareCopy[d.id], rank: i + 1, tier: tierOf(i + 1) };
      return item;
    });
}
