/** Shared shame score (gh spec score.ts). STUB. */
import type { ShameItem } from './models';
/** raw = Σ severity × log2(1+count) × weight(id); score = round(100 × (1 − e^(−raw/25))) */
export function computeShameScore(items: ShameItem[], weights: Record<string, number> = {}): number { void items; void weights; return 0; }
/** <15 Squeaky Clean, <40 Mildly Chaotic, <70 Menace, else Legendary Disaster */
export function shameLabel(score: number): string { void score; return 'Squeaky Clean'; }
/** severity desc, then count desc */
export function sortShame(items: ShameItem[]): ShameItem[] { return [...items]; }
