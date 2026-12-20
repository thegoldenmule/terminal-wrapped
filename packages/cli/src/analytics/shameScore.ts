/** Shared shame score (gh spec score.ts), used by Claude, GitHub and the combined hall of shame. */
import type { ShameItem } from './models';

/**
 * Default per-id weights (1.0 when absent). Keys may be a bare id ("temper") or
 * "source:id" ("github:temper") for source-specific overrides; the latter wins.
 */
export const DEFAULT_SHAME_WEIGHTS: Record<string, number> = {
  // GitHub
  'rubber-stamp': 1.5,
  'merged-red': 1.5,
  reverted: 1.5,
  'ghost-towns': 1.5,
  // GitHub + Claude
  temper: 1.5,
  // Claude
  interruptions: 1.5,
};

/** Curve constant: score = 100 × (1 − e^(−raw/SHAME_CURVE)). */
export const SHAME_CURVE = 100;

function weightFor(item: ShameItem, weights: Record<string, number>): number {
  const scoped = `${item.source}:${item.id}`;
  const w =
    weights[scoped] ?? weights[item.id] ?? DEFAULT_SHAME_WEIGHTS[scoped] ?? DEFAULT_SHAME_WEIGHTS[item.id] ?? 1;
  return Number.isFinite(w) && w >= 0 ? w : 1;
}

export interface ShameScoreOptions {
  /**
   * Number of sources contributing items (combined score only). The raw sum is divided
   * by sqrt(sourceCount) before the curve so adding sources doesn't inflate the score.
   */
  sourceCount?: number;
}

/** Σ severity × log2(1+count) × weight(id) */
export function rawShame(items: ShameItem[], weights: Record<string, number> = {}): number {
  let raw = 0;
  for (const item of items) {
    const count = Number.isFinite(item.count) && item.count > 0 ? item.count : 0;
    const severity = Number.isFinite(item.severity) ? item.severity : 1;
    raw += severity * Math.log2(1 + count) * weightFor(item, weights);
  }
  return raw;
}

/**
 * raw = Σ severity × log2(1+count) × weight(id) [÷ sqrt(sourceCount)];
 * score = round(100 × (1 − e^(−raw/100))).
 * `weights` overrides DEFAULT_SHAME_WEIGHTS per key.
 */
export function computeShameScore(
  items: ShameItem[],
  weights: Record<string, number> = {},
  opts: ShameScoreOptions = {},
): number {
  let raw = rawShame(items, weights);
  const n = opts.sourceCount ?? 1;
  if (n > 1) raw /= Math.sqrt(n);
  if (!(raw > 0)) return 0;
  const score = Math.round(100 * (1 - Math.exp(-raw / SHAME_CURVE)));
  return Math.max(0, Math.min(100, score));
}

/** <15 Squeaky Clean, <40 Mildly Chaotic, <70 Menace, else Legendary Disaster */
export function shameLabel(score: number): string {
  if (!(score >= 15)) return 'Squeaky Clean';
  if (score < 40) return 'Mildly Chaotic';
  if (score < 70) return 'Menace';
  return 'Legendary Disaster';
}

/** severity desc, then count desc (stable) */
export function sortShame(items: ShameItem[]): ShameItem[] {
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => b.item.severity - a.item.severity || b.item.count - a.item.count || a.i - b.i)
    .map(({ item }) => item);
}
