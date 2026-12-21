/**
 * Where each word of the word cloud goes. Pure and deterministic: the same words in the same box
 * always give the same cloud. Imports nothing (runs under node --test); the caller measures text.
 *
 * Each word is a box, as tight as its letters. Boxes are placed largest first, each at the free spot
 * nearest the middle along a spiral, and the whole cloud is made as large as the space allows. When
 * the words would get too small to read, the least frequent are left out.
 */

/** Fewer different misspellings than this make a thin cloud, so no slide. */
export const MISSPELLINGS_MIN = 8;

export interface CloudWord {
  word: string;
  count: number;
}

/** A word's ink box at font size 1: its width, and how far it reaches above and below the baseline. */
export interface InkBox {
  width: number;
  ascent: number;
  descent: number;
}

export type Measure = (word: string, weight: number) => InkBox;

export interface PlacedWord {
  word: string;
  /** font size, px */
  size: number;
  weight: number;
  /** 0-based; the caller maps it to a colour */
  colour: number;
  /** reads bottom to top */
  upright: boolean;
  /** the middle of the baseline, px from the top left of the box */
  x: number;
  y: number;
  /** the ink box, px */
  box: Rect;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CloudOptions {
  width: number;
  height: number;
  /** no word is set smaller than this, px */
  minSize: number;
  /** nor larger than this, px */
  maxSize: number;
  /** how many colours the caller has */
  colours: number;
  measure: Measure;
  /** where the largest word starts from, as a share of the height; default the middle */
  middle?: number;
}

const WEIGHTS = [900, 600, 800, 500, 900, 700];
/** Space kept around each word, as a share of the smallest font size. */
const GAP = 0.16;
/** The most frequent word is at most this many times the size of the least frequent. */
const MAX_RATIO = 2.4;
/** Which words stand upright: a few arrangements to try, the one that lets the words be largest wins. */
const UPRIGHT_PATTERNS: readonly (readonly [every: number, from: number])[] = [[4, 2], [5, 3], [3, 1], [6, 4], [4, 3], [7, 2]];
const UPRIGHT_MAX_LETTERS = 9;

/** Size relative to the least frequent word: the area grows with the count. */
export function relativeSize(count: number, least: number): number {
  return Math.min(MAX_RATIO, Math.sqrt(count / Math.max(1, least)));
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

interface Styled {
  word: string;
  scale: number;
  weight: number;
  colour: number;
  upright: boolean;
  /** ink size at font size 1, turned if upright */
  w: number;
  h: number;
  ink: InkBox;
}

function style(words: readonly CloudWord[], pattern: readonly [number, number], o: CloudOptions): Styled[] {
  const least = Math.min(...words.map((w) => w.count));
  const [every, from] = pattern;
  return words
    .map(({ word, count }, i): Styled => {
      const weight = WEIGHTS[i % WEIGHTS.length];
      const ink = o.measure(word, weight);
      const upright = i % every === from && word.length <= UPRIGHT_MAX_LETTERS;
      const long = ink.width;
      const tall = ink.ascent + ink.descent;
      return {
        word, weight, upright, ink,
        scale: relativeSize(count, least),
        colour: i % o.colours,
        w: upright ? tall : long,
        h: upright ? long : tall,
      };
    })
    .sort((a, b) => b.scale ** 2 * b.w * b.h - a.scale ** 2 * a.w * a.h || (a.word < b.word ? -1 : 1));
}

/** Place every word with the least frequent at `unit` px, or null when they don't all fit. */
function place(words: readonly Styled[], unit: number, o: CloudOptions): PlacedWord[] | null {
  const gap = unit * GAP;
  const step = Math.max(2, unit / 6);
  const stretch = o.width / o.height;
  const middle = o.middle ?? 0.5;
  const limit = Math.hypot(o.width, o.height) * Math.max(middle, 1 - middle);
  const placed: PlacedWord[] = [];
  for (const s of words) {
    const size = Math.min(o.maxSize, unit * s.scale);
    const w = s.w * size;
    const h = s.h * size;
    if (w > o.width || h > o.height) return null;
    let box: Rect | null = null;
    // an outward spiral, as wide for its height as the box is
    for (let r = 0, angle = placed.length; r <= limit && !box; ) {
      const cx = o.width / 2 + r * Math.cos(angle) * Math.sqrt(stretch);
      const cy = o.height * middle + (r * Math.sin(angle)) / Math.sqrt(stretch);
      const at: Rect = { left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 };
      const inside = at.left >= 0 && at.top >= 0 && at.right <= o.width && at.bottom <= o.height;
      if (inside && !placed.some((p) => overlaps(at, p.box, gap))) box = at;
      const turn = step / Math.max(step, r);
      angle += turn;
      r += (step * turn) / (Math.PI * 2) + step / 40;
    }
    if (!box) return null;
    placed.push({
      word: s.word, size, weight: s.weight, colour: s.colour, upright: s.upright, box,
      // the baseline sits `descent` in from the ink box's bottom (upright: from its right)
      x: s.upright ? box.right - s.ink.descent * size : (box.left + box.right) / 2,
      y: s.upright ? (box.top + box.bottom) / 2 : box.bottom - s.ink.descent * size,
    });
  }
  return placed;
}

/** Move the cloud as a whole so that it sits in the middle of the box. */
function centre(words: PlacedWord[], o: CloudOptions): PlacedWord[] {
  const dx = (o.width - Math.min(...words.map((p) => p.box.left)) - Math.max(...words.map((p) => p.box.right))) / 2;
  const dy = (o.height - Math.min(...words.map((p) => p.box.top)) - Math.max(...words.map((p) => p.box.bottom))) / 2;
  return words.map((p) => ({
    ...p,
    x: p.x + dx,
    y: p.y + dy,
    box: { left: p.box.left + dx, right: p.box.right + dx, top: p.box.top + dy, bottom: p.box.bottom + dy },
  }));
}

/** The largest arrangement of exactly these words, or null when they don't fit at the smallest size. */
function largest(words: readonly CloudWord[], o: CloudOptions): PlacedWord[] | null {
  let best: PlacedWord[] | null = null;
  let low = o.minSize;
  for (const pattern of UPRIGHT_PATTERNS) {
    const styled = style(words, pattern, o);
    // only a larger size than the best so far is of interest
    const first = place(styled, best ? low * 1.02 : low, o);
    if (!first) continue;
    best = first;
    let high = o.maxSize;
    for (let i = 0; i < 9 && high - low > 0.5; i++) {
      const mid = (low + high) / 2;
      const next = place(styled, mid, o);
      if (next) {
        best = next;
        low = mid;
      } else high = mid;
    }
  }
  return best;
}

/** Lay out the cloud: all the words if they fit, else as many of the first (most frequent) as do. */
export function layoutCloud(words: readonly CloudWord[], o: CloudOptions): PlacedWord[] {
  if (words.length === 0 || o.width <= 0 || o.height <= 0) return [];
  let best = largest(words, o);
  if (!best) {
    let fits = 0;
    let tooMany = words.length;
    while (tooMany - fits > 1) {
      const n = (fits + tooMany) >> 1;
      const next = largest(words.slice(0, n), o);
      if (next) {
        best = next;
        fits = n;
      } else tooMany = n;
    }
  }
  return best ? centre(best, o) : [];
}
