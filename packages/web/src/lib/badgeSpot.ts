/**
 * Where the achievement sits on the word cloud: a rectangle turned a few degrees, over the smaller
 * words and never over the biggest one, whatever the window. Pure and deterministic (runs under
 * node --test); the caller measures the badge and the words.
 *
 * Every spot in the cloud's box is tried and the one that hides the least wins, big words counting
 * most. When the biggest word leaves no room (a low window), the cloud is laid out again with that
 * word nearer the top, then smaller too.
 */

import { layoutCloud, type CloudOptions, type CloudWord, type PlacedWord, type Rect } from './wordCloud.ts';

export interface Badge {
  /** before turning, px */
  width: number;
  height: number;
  /** degrees, clockwise */
  angle: number;
  /** the badge's outline: kept inside the cloud's box, px */
  edge: number;
}

export interface Spot {
  /** the middle of the badge, px from the top left of the cloud's box */
  x: number;
  y: number;
}

/** Kept free between the badge's outline and the biggest word, px. */
const CLEAR = 4;
/** At least this share of the badge lies on words, where possible: it is stuck on the cloud, not beside it. */
const ON_WORDS = 0.12;
/** Words tied for the largest type are all kept clear when there are at most this many, and it can be done. */
const LARGE_MAX = 4;
/** Where the middle of the cloud goes, as a share of the height, until the badge finds a spot. */
const MIDDLES = [0.5, 0.4, 0.3, 0.2, 0.1];
/** Then the largest type is held to this share of what it could be. */
const SHRINK = [1, 0.85, 0.7, 0.55];

const area = (r: Rect) => (r.right - r.left) * (r.bottom - r.top);

/**
 * The words the badge must never touch: the most frequent one (the first given, always in the
 * largest type) and, when another word has more ink, that one.
 */
export function biggestWords(placed: readonly PlacedWord[], words: readonly CloudWord[]): PlacedWord[] {
  if (placed.length === 0) return [];
  const most = placed.reduce((a, b) => (area(b.box) > area(a.box) ? b : a));
  const lead = placed.find((p) => p.word === words[0]?.word) ?? most;
  return most === lead ? [lead] : [lead, most];
}

/** Those, and any others in type as large, unless there are too many to go round. */
function largeWords(placed: readonly PlacedWord[], biggest: readonly PlacedWord[]): readonly PlacedWord[] {
  const top = Math.max(...placed.map((p) => p.size));
  const large = placed.filter((p) => biggest.includes(p) || p.size > top - 0.01);
  return large.length <= LARGE_MAX ? large : biggest;
}

/** True when the turned badge, grown by `margin` all round, touches the rectangle (separating axes). */
export function badgeTouches(spot: Spot, badge: Badge, r: Rect, margin = 0): boolean {
  const a = (badge.angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const hw = badge.width / 2 + margin;
  const hh = badge.height / 2 + margin;
  const rw = (r.right - r.left) / 2;
  const rh = (r.bottom - r.top) / 2;
  const dx = (r.left + r.right) / 2 - spot.x;
  const dy = (r.top + r.bottom) / 2 - spot.y;
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  return (
    Math.abs(dx) < rw + hw * c + hh * s &&
    Math.abs(dy) < rh + hw * s + hh * c &&
    Math.abs(dx * cos + dy * sin) < hw + rw * c + rh * s &&
    Math.abs(dy * cos - dx * sin) < hh + rw * s + rh * c
  );
}

/** The share of a rectangle that the turned badge hides, sampled. */
function hidden(spot: Spot, badge: Badge, r: Rect): number {
  if (!badgeTouches(spot, badge, r, badge.edge)) return 0;
  const a = (badge.angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const hw = badge.width / 2 + badge.edge;
  const hh = badge.height / 2 + badge.edge;
  const N = 6;
  let inside = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const dx = r.left + ((i + 0.5) / N) * (r.right - r.left) - spot.x;
      const dy = r.top + ((j + 0.5) / N) * (r.bottom - r.top) - spot.y;
      if (Math.abs(dx * cos + dy * sin) <= hw && Math.abs(dy * cos - dx * sin) <= hh) inside++;
    }
  }
  return inside / (N * N);
}

/** The best spot for the badge in the cloud's box that touches none of `keep`, or null when there is none. */
export function badgeSpot(
  placed: readonly PlacedWord[],
  box: { width: number; height: number },
  badge: Badge,
  keep: readonly PlacedWord[],
): Spot | null {
  if (placed.length === 0) return null;
  const a = (badge.angle * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  // half the turned badge, outline included
  const hx = (badge.width / 2 + badge.edge) * c + (badge.height / 2 + badge.edge) * s;
  const hy = (badge.width / 2 + badge.edge) * s + (badge.height / 2 + badge.edge) * c;
  const spanX = box.width - 2 * hx;
  const spanY = box.height - 2 * hy;
  if (spanX < 0 || spanY < 0) return null;
  const top = Math.max(...placed.map((p) => p.size));
  const nx = Math.ceil(spanX / 8);
  const ny = Math.ceil(spanY / 8);
  let best: Spot | null = null;
  let least = Infinity;
  for (let j = ny; j >= 0; j--) {
    for (let i = nx; i >= 0; i--) {
      const u = nx ? i / nx : 0;
      const v = ny ? j / ny : 0;
      const spot = { x: hx + u * spanX, y: hy + v * spanY };
      if (keep.some((p) => badgeTouches(spot, badge, p.box, badge.edge + CLEAR))) continue;
      let cost = 0.1 * (1 - v) + 0.05 * (1 - u); // all else equal, the lower right
      let onWords = 0;
      for (const p of placed) {
        const share = hidden(spot, badge, p.box);
        cost += share * (p.size / top) ** 2;
        onWords += share * area(p.box);
      }
      if (onWords < ON_WORDS * badge.width * badge.height) cost += 10;
      if (cost < least) {
        least = cost;
        best = spot;
      }
    }
  }
  return best;
}

/**
 * The cloud and the badge on it. `spot` clears the biggest word; only in a box too small for the
 * two of them does it fall back to the bottom of the box.
 */
export function cloudWithBadge(words: readonly CloudWord[], o: CloudOptions, badge: Badge): { placed: PlacedWord[]; spot: Spot } {
  const first = layoutCloud(words, o);
  const largest = Math.max(o.minSize, ...first.map((p) => p.size));
  for (const middle of MIDDLES) {
    const placed = middle === MIDDLES[0] ? first : layoutCloud(words, { ...o, middle });
    const spot = badgeSpot(placed, o, badge, largeWords(placed, biggestWords(placed, words)));
    if (spot) return { placed, spot };
  }
  for (const shrink of SHRINK) {
    const maxSize = shrink === 1 ? o.maxSize : Math.max(o.minSize, largest * shrink);
    for (const middle of MIDDLES) {
      const placed = shrink === 1 && middle === MIDDLES[0] ? first : layoutCloud(words, { ...o, maxSize, middle });
      const spot = badgeSpot(placed, o, badge, biggestWords(placed, words));
      if (spot) return { placed, spot };
    }
  }
  return { placed: first, spot: { x: o.width / 2, y: o.height - badge.height / 2 } };
}
