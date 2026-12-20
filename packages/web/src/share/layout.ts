/**
 * Pure card layout: ShareData → draw ops (roast-contract §7, sarcastic-deck §4). No DOM; text is
 * measured through the injected `measure`, so Node tests can run it with a fake and the canvas with
 * the real one. All coordinates are logical card pixels; text `y` is the top of the line.
 *
 * Look: one vivid background per card (theme.ts, picked from the persona), one ink colour for every
 * word, huge type, tonal shapes that only ever raise contrast.
 */

import {
  CLEAN_LINE,
  SAMPLE_NOTE,
  chargesFor,
  resolutionLine,
  resolveCard,
  starred,
  yearTotals,
  type ShareCardSpec,
  type ShareCharge,
  type ShareData,
} from './data.ts';
import { themeFor, type CardTheme } from './theme.ts';

export interface Font {
  size: number;
  weight: 400 | 600 | 700 | 800 | 900;
  italic?: boolean;
}

export type Measure = (text: string, font: Font) => number;
export type Align = 'left' | 'right' | 'center';

export type DrawOp =
  /** `bleed`: a decorative shape that may run off the card edge */
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lineWidth?: number; radius?: number; bleed?: boolean }
  | { kind: 'circle'; x: number; y: number; r: number; fill: string; bleed?: boolean }
  | { kind: 'text'; x: number; y: number; text: string; font: Font; color: string; align: Align }
  /** translate to (x, y), rotate (radians), then draw `ops` relative to that point */
  | { kind: 'group'; x: number; y: number; rotate: number; ops: DrawOp[] };

export const CARD_SIZES = {
  summary: { w: 1200, h: 630 },
  story: { w: 1080, h: 1920 },
  offense: { w: 1080, h: 1080 },
} as const;

export const MARGIN = 60;

/**
 * Every word a card draws that isn't data (sarcastic-deck §4): in voice, never a flat label.
 * The data's own words (persona, stats, titles, share lines) come from the CLI.
 */
export const CARD_COPY = {
  /** above the persona name, on the summary and story cards */
  persona: 'HR HAS CLASSIFIED YOU AS',
  /** the top of the summary card's score disc; the band label under the number carries the joke. Not "personal best": nothing was compared with past years */
  scoreDisc: 'SHAME, SCORED',
  /** the story card's score band */
  scoreBand: 'SHAME SCORE. LOWER WAS AVAILABLE.',
  /** above the story card's offense list */
  lowlights: 'LOWLIGHTS, RANKED',
  lowlightsNone: 'LOWLIGHTS',
  /** above the story card's resolution */
  resolution: "NEW YEAR'S RESOLUTION. NO PRESSURE.",
  /** the offense card's foot, before the persona name */
  filedUnder: 'Filed under:',
} as const;

/** The offense card's eyebrow: "LOWLIGHT #1. THE HEADLINER." or "LOWLIGHT #4 OF 18. NOT EVEN THE WORST." */
export function lowlightEyebrow(rank: number, total: number): string {
  return rank === 1 ? 'LOWLIGHT #1. THE HEADLINER.' : `LOWLIGHT #${rank} OF ${Math.max(rank, total)}. NOT EVEN THE WORST.`;
}

/** The story card's caption under each year total: the number stays true, the caption carries the joke. */
export function totalCaption(what: string): string {
  if (/^contribution/.test(what)) return `${what}. Choices were made.`;
  if (/^PRs? merged/.test(what)) return `${what}. You found the button.`;
  return what;
}

// ------------------------------------------------------------------ helpers

function splitLongWord(word: string, font: Font, maxWidth: number, measure: Measure): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of Array.from(word)) {
    if (cur && measure(cur + ch, font) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Greedy word wrap. A word wider than the line is broken by characters. */
export function wrapLines(text: string, font: Font, maxWidth: number, measure: Measure): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const pieces = measure(w, font) > maxWidth ? splitLongWord(w, font, maxWidth, measure) : [w];
    for (const piece of pieces) {
      const next = cur ? `${cur} ${piece}` : piece;
      if (cur && measure(next, font) > maxWidth) {
        lines.push(cur);
        cur = piece;
      } else {
        cur = next;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Shorten with "…" until it fits. */
export function ellipsize(text: string, font: Font, maxWidth: number, measure: Measure): string {
  if (measure(text, font) <= maxWidth) return text;
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const s = chars.slice(0, mid).join('').trimEnd() + '…';
    if (measure(s, font) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? chars.slice(0, lo).join('').trimEnd() + '…' : '';
}

export interface FitSpec {
  max: number;
  min: number;
  weight: Font['weight'];
  italic?: boolean;
  maxWidth: number;
  maxLines: number;
  /** line box height as a multiple of the size */
  lineHeight?: number;
  /** total block height limit */
  maxHeight?: number;
}

export interface FitResult {
  font: Font;
  lines: string[];
  lineHeight: number;
  height: number;
}

/** Largest size from max down to min (step 2) whose wrap fits; at min, extra lines are cut with "…". */
export function fitText(text: string, spec: FitSpec, measure: Measure): FitResult {
  const lh = spec.lineHeight ?? 1.15;
  for (let size = spec.max; size >= spec.min; size -= 2) {
    const font: Font = { size, weight: spec.weight, ...(spec.italic ? { italic: true } : {}) };
    const lines = wrapLines(text, font, spec.maxWidth, measure);
    const height = lines.length * size * lh;
    if (lines.length <= spec.maxLines && (spec.maxHeight === undefined || height <= spec.maxHeight)) {
      return { font, lines, lineHeight: size * lh, height };
    }
  }
  const font: Font = { size: spec.min, weight: spec.weight, ...(spec.italic ? { italic: true } : {}) };
  let maxLines = spec.maxLines;
  if (spec.maxHeight !== undefined) maxLines = Math.max(1, Math.min(maxLines, Math.floor(spec.maxHeight / (spec.min * lh))));
  const all = wrapLines(text, font, spec.maxWidth, measure);
  const lines = all.slice(0, maxLines);
  if (all.length > maxLines) {
    lines[maxLines - 1] = ellipsize(`${lines[maxLines - 1]} ${all.slice(maxLines).join(' ')}`, font, spec.maxWidth, measure);
    // ellipsize keeps the start; make sure the cut line really ends with the ellipsis
    if (!lines[maxLines - 1].endsWith('…')) lines[maxLines - 1] = ellipsize(`${lines[maxLines - 1]}…`, font, spec.maxWidth, measure);
  }
  return { font, lines, lineHeight: spec.min * lh, height: lines.length * spec.min * lh };
}

function pushLines(ops: DrawOp[], fit: FitResult, x: number, y: number, color: string, align: Align = 'left'): number {
  fit.lines.forEach((text, i) => ops.push({ kind: 'text', x, y: y + i * fit.lineHeight, text, font: fit.font, color, align }));
  return y + fit.height;
}

function oneLine(text: string, spec: Omit<FitSpec, 'maxLines'>, measure: Measure): FitResult {
  return fitText(text, { ...spec, maxLines: 1 }, measure);
}

/** "GITHUB WRAPPED 2026" top left, exact dates top right; returns the header's bottom. */
function header(ops: DrawOp[], data: ShareData, w: number, t: CardTheme, size: number, measure: Measure): number {
  const inner = w - 2 * MARGIN;
  const min = Math.round(size * 0.65);
  const label = oneLine(`GITHUB WRAPPED ${data.label}`.toUpperCase(), { max: size, min, weight: 900, maxWidth: inner * 0.55 }, measure);
  pushLines(ops, label, MARGIN, MARGIN, t.ink);
  const dates = oneLine(data.dates, { max: size, min, weight: 600, maxWidth: inner * 0.45 - 16 }, measure);
  pushLines(ops, dates, w - MARGIN, MARGIN, t.ink, 'right');
  return MARGIN + Math.max(label.height, dates.height);
}

/** Sample footnote at the very foot; returns the new bottom limit. */
function sampleNote(ops: DrawOp[], show: boolean, h: number, t: CardTheme, size = 18): number {
  const bottom = h - MARGIN;
  if (!show) return bottom;
  ops.push({ kind: 'text', x: MARGIN, y: bottom - size, text: SAMPLE_NOTE, font: { size, weight: 600 }, color: t.ink, align: 'left' });
  return bottom - size - 12;
}

/** Quote block sitting on `bottom`; returns its top. */
function quoteBlock(ops: DrawOp[], quote: string | undefined, bottom: number, w: number, max: number, min: number, t: CardTheme, measure: Measure): number {
  if (!quote) return bottom;
  const fit = fitText(`“${quote}”`, { max, min, weight: 600, italic: true, maxWidth: w - 2 * MARGIN, maxLines: 2, lineHeight: 1.25 }, measure);
  const top = bottom - fit.height;
  pushLines(ops, fit, MARGIN, top, t.ink);
  return top;
}

/** The year's busiest days, tallest first (no dates, no gaps), as a skyline along the bottom edge. */
function skyline(ops: DrawOp[], values: readonly number[], w: number, h: number, maxH: number, t: CardTheme): void {
  if (!values.length) return;
  // square roots, so one huge day doesn't flatten the rest
  const max = Math.sqrt(Math.max(...values));
  if (max <= 0) return;
  const gap = 6;
  const n = values.length;
  const bw = (w - gap * (n + 1)) / n;
  values.forEach((v, i) => {
    const bh = Math.max(6, (maxH * Math.sqrt(v)) / max);
    ops.push({ kind: 'rect', x: gap + i * (bw + gap), y: h - bh, w: bw, h: bh, fill: t.deco });
  });
}

/**
 * A stat on one line: shrink from max to min, then cut the words with "…". The sample "*" is never cut.
 */
function statLine(c: ShareCharge, max: number, min: number, weight: Font['weight'], maxWidth: number, measure: Measure): { text: string; font: Font } {
  const full = starred(c);
  for (let size = max; size >= min; size -= 2) {
    const font: Font = { size, weight };
    if (measure(full, font) <= maxWidth) return { text: full, font };
  }
  const font: Font = { size: min, weight };
  const star = c.sample ? '*' : '';
  return { text: ellipsize(c.stat, font, maxWidth - (star ? measure(star, font) : 0), measure) + star, font };
}

/** Keep the sample "*" on a wrapped, possibly cut, stat block. */
function keepStar(fit: FitResult, c: ShareCharge, maxWidth: number, measure: Measure): FitResult {
  if (!c.sample) return fit;
  const last = fit.lines.length - 1;
  if (last < 0 || fit.lines[last].endsWith('*')) return fit;
  const lines = [...fit.lines];
  lines[last] = ellipsize(lines[last], fit.font, maxWidth - measure('*', fit.font), measure) + '*';
  return { ...fit, lines };
}

// ------------------------------------------------------------------- cards

function background(w: number, h: number, t: CardTheme): DrawOp[] {
  return [{ kind: 'rect', x: 0, y: 0, w, h, fill: t.bg }];
}

/** The largest size from max down whose text fits maxWidth on one line. */
function shrinkToWidth(text: string, max: number, min: number, weight: Font['weight'], maxWidth: number, measure: Measure): Font {
  for (let size = max; size > min; size -= 2) {
    if (measure(text, { size, weight }) <= maxWidth) return { size, weight };
  }
  return { size: min, weight };
}

/** Half the width of a circle of radius r at height y from its centre. */
function chord(r: number, y: number): number {
  return Math.sqrt(Math.max(0, r * r - y * y));
}

/** Summary card: the score in an ink disc; its words fit inside the disc, not only its square. */
const BADGE = { cx: 1010, cy: 262, r: 140 };

function summaryCard(data: ShareData, charges: ShareCharge[], t: CardTheme, measure: Measure): DrawOp[] {
  const { w, h } = CARD_SIZES.summary;
  const ops = background(w, h, t);
  ops.push({ kind: 'circle', x: BADGE.cx + 40, y: BADGE.cy - 30, r: 230, fill: t.deco, bleed: true });
  skyline(ops, data.bars, w, h, 150, t);
  header(ops, data, w, t, 22, measure);

  const colW = BADGE.cx - BADGE.r - 40 - MARGIN;
  pushLines(ops, oneLine(CARD_COPY.persona, { max: 20, min: 14, weight: 800, maxWidth: colW }, measure), MARGIN, 118, t.ink);
  const sideH = data.persona.sideOf ? 40 : 0;
  // a quote needs room for three offenses, so the name starts smaller
  const name = fitText(data.persona.name, {
    max: data.quote ? 72 : 96, min: 52, weight: 900, maxWidth: colW, maxLines: 2, lineHeight: 1.0, maxHeight: 392 - 150 - sideH,
  }, measure);
  let personaEnd = pushLines(ops, name, MARGIN, 150, t.ink);
  if (data.persona.sideOf) {
    const side = oneLine(`with a side of ${data.persona.sideOf}`, { max: 28, min: 18, weight: 600, maxWidth: colW }, measure);
    personaEnd = pushLines(ops, side, MARGIN, personaEnd + 8, t.ink);
  }

  const badge: DrawOp[] = [{ kind: 'circle', x: 0, y: 0, r: BADGE.r, fill: t.ink }];
  pushLines(badge, oneLine(CARD_COPY.scoreDisc, { max: 18, min: 12, weight: 800, maxWidth: 2 * chord(BADGE.r, 92) - 40 }, measure), 0, -90, t.bg, 'center');
  const score = String(data.score);
  const scoreFont = shrinkToWidth(score, 120, 60, 900, 2 * chord(BADGE.r, 60) - 30, measure);
  badge.push({ kind: 'text', x: 0, y: -scoreFont.size / 2 + 2, text: score, font: scoreFont, color: t.bg, align: 'center' });
  pushLines(badge, oneLine(data.scoreLabel.toUpperCase(), { max: 18, min: 11, weight: 800, maxWidth: 2 * chord(BADGE.r, 92) - 30 }, measure), 0, 70, t.bg, 'center');
  ops.push({ kind: 'group', x: BADGE.cx, y: BADGE.cy, rotate: 0, ops: badge });

  // foot, then quote, from the bottom up
  let bottom = sampleNote(ops, charges.some((c) => c.sample), h, t, 16);
  const footY = bottom - 22;
  // the flat "N contributions · N PRs merged" line is gone: the skyline already shows the year
  pushLines(ops, oneLine(resolutionLine(data), { max: 22, min: 15, weight: 600, maxWidth: w - 2 * MARGIN }, measure), MARGIN, footY, t.ink);
  bottom = quoteBlock(ops, data.quote, footY - 14, w, 24, 18, t, measure);
  const limit = bottom - (data.quote ? 10 : 16);
  const badgeBottom = BADGE.cy + BADGE.r + 8;
  const rightAt = (y: number) => (y < badgeBottom ? BADGE.cx - BADGE.r - 24 : w - MARGIN);

  if (!charges.length) {
    const y = Math.max(personaEnd + 20, Math.min(410, limit - 32));
    pushLines(ops, oneLine(CLEAN_LINE, { max: 32, min: 20, weight: 900, maxWidth: rightAt(y) - MARGIN }, measure), MARGIN, y, t.ink);
    return ops;
  }

  // offenses: from y=410, 46px apart; a quote moves them up, then tightens, then steps the type down
  const LADDER: { stat: number; title: number; step: number }[] = [
    { stat: 30, title: 24, step: 46 },
    { stat: 30, title: 24, step: 38 },
    { stat: 26, title: 20, step: 32 },
    { stat: 22, title: 18, step: 27 },
  ];
  let rows = charges;
  let rung = LADDER[0];
  let top = 410;
  const need = (n: number, r: typeof rung) => (n - 1) * r.step + r.stat + 4;
  for (const r of LADDER) {
    rung = r;
    top = 410;
    if (top + need(rows.length, r) > limit) top = Math.max(personaEnd + 16, limit - need(rows.length, r));
    if (top + need(rows.length, r) <= limit) break;
  }
  while (rows.length && top + need(rows.length, rung) > limit) rows = rows.slice(0, -1);
  rows.forEach((c, i) => {
    const y = top + i * rung.step;
    const right = rightAt(y);
    ops.push({ kind: 'text', x: MARGIN, y, text: String(c.rank), font: { size: rung.stat, weight: 900 }, color: t.ink, align: 'left' });
    const sx = MARGIN + Math.round(rung.stat * 1.4);
    const { text: stat, font: statFont } = statLine(c, rung.stat, Math.min(rung.stat, 18), 900, right - sx, measure);
    ops.push({ kind: 'text', x: sx, y: y + (rung.stat - statFont.size) / 2, text: stat, font: statFont, color: t.ink, align: 'left' });
    const tx = sx + measure(stat, statFont) + 18;
    const titleFont: Font = { size: rung.title, weight: 600 };
    if (right - tx >= 60) {
      const title = ellipsize(c.title, titleFont, right - tx, measure);
      if (title) ops.push({ kind: 'text', x: tx, y: y + (rung.stat - rung.title) * 0.75, text: title, font: titleFont, color: t.ink, align: 'left' });
    }
  });
  return ops;
}

function storyCard(data: ShareData, charges: ShareCharge[], t: CardTheme, measure: Measure): DrawOp[] {
  const { w, h } = CARD_SIZES.story;
  const inner = w - 2 * MARGIN;
  const ops = background(w, h, t);
  ops.push({ kind: 'circle', x: w - 120, y: 300, r: 380, fill: t.deco, bleed: true });
  skyline(ops, data.bars, w, h, 280, t);
  let y = header(ops, data, w, t, 30, measure) + 70;

  if (data.handle) y = pushLines(ops, oneLine(data.handle, { max: 36, min: 22, weight: 800, maxWidth: inner }, measure), MARGIN, y - 20, t.ink) + 36;
  y = pushLines(ops, oneLine(CARD_COPY.persona, { max: 34, min: 22, weight: 800, maxWidth: inner }, measure), MARGIN, y, t.ink) + 18;
  const nameTop = y;

  // foot, from the bottom up: sample note, totals, quote, resolution
  let bottom = sampleNote(ops, charges.some((c) => c.sample), h, t, 22);
  const totals = yearTotals(data);
  if (totals.length) {
    const numSize = 84;
    const colW = inner / totals.length;
    // one line if it fits at 22px or more; two only when it must
    const captions = totals.map(([, what]) => {
      const spec = { max: 30, min: 22, weight: 700 as const, maxWidth: colW - 24, lineHeight: 1.15 };
      const one = fitText(totalCaption(what), { ...spec, maxLines: 1 }, measure);
      return one.lines[0]?.endsWith('…') ? fitText(totalCaption(what), { ...spec, maxLines: 2 }, measure) : one;
    });
    const captionH = Math.max(...captions.map((c) => c.height));
    const top = bottom - numSize - 6 - captionH;
    totals.forEach(([n], i) => {
      const x = MARGIN + i * colW;
      const nf = shrinkToWidth(n, numSize, 40, 900, colW - 24, measure);
      ops.push({ kind: 'text', x, y: top + (numSize - nf.size), text: n, font: nf, color: t.ink, align: 'left' });
      pushLines(ops, captions[i], x, top + numSize + 6, t.ink);
    });
    bottom = top - 44;
  }
  bottom = quoteBlock(ops, data.quote, bottom, w, 36, 26, t, measure);
  if (data.quote) bottom -= 36;
  const sentence = fitText(data.persona.sentence, { max: data.quote ? 42 : 48, min: 30, weight: 800, maxWidth: inner, maxLines: 3, lineHeight: 1.15 }, measure);
  bottom -= sentence.height;
  pushLines(ops, sentence, MARGIN, bottom, t.ink);
  const resolution = oneLine(CARD_COPY.resolution, { max: 30, min: 22, weight: 800, maxWidth: inner }, measure);
  bottom -= resolution.height + 12;
  pushLines(ops, resolution, MARGIN, bottom, t.ink);
  const limit = bottom - 48;

  // the persona gets what five comfortable rows leave over, from 3 lines down to 2 at 64px
  const side = data.persona.sideOf ? oneLine(`with a side of ${data.persona.sideOf}`, { max: 42, min: 26, weight: 600, maxWidth: inner }, measure) : undefined;
  const BAND_H = 210;
  const afterName = (side ? side.height + 14 : 0) + 40 + BAND_H + 48 + 34 * 1.15 + 24;
  const roomyRows = 4 * 96 + 40 * 1.1 + 6 + 26 * 1.15;
  const nameMax = Math.max(130, Math.min(300, limit - nameTop - afterName - roomyRows));
  y = pushLines(ops, fitText(data.persona.name, { max: 150, min: 64, weight: 900, maxWidth: inner, maxLines: 3, lineHeight: 1.0, maxHeight: nameMax }, measure), MARGIN, y, t.ink);
  if (side) y = pushLines(ops, side, MARGIN, y + 14, t.ink);

  // score band: full-width ink, words in the background colour
  const band = { y: y + 40, h: BAND_H };
  ops.push({ kind: 'rect', x: 0, y: band.y, w, h: band.h, fill: t.ink });
  pushLines(ops, oneLine(CARD_COPY.scoreBand, { max: 30, min: 20, weight: 800, maxWidth: inner }, measure), MARGIN, band.y + 30, t.bg);
  const scoreFont = shrinkToWidth(String(data.score), 130, 90, 900, 300, measure);
  ops.push({ kind: 'text', x: MARGIN, y: band.y + 70, text: String(data.score), font: scoreFont, color: t.bg, align: 'left' });
  const outOfX = MARGIN + measure(String(data.score), scoreFont) + 10;
  const outOf: Font = { size: 48, weight: 800 };
  ops.push({ kind: 'text', x: outOfX, y: band.y + 70 + scoreFont.size - outOf.size - 6, text: '/100', font: outOf, color: t.bg, align: 'left' });
  const labelX = outOfX + measure('/100', outOf) + 40;
  const label = fitText(data.scoreLabel, { max: 48, min: 26, weight: 900, maxWidth: w - MARGIN - labelX, maxLines: 3, lineHeight: 1.05, maxHeight: band.h - 80 }, measure);
  // beside the score, under the band's eyebrow (which may run the full width)
  const labelTop = band.y + 70 + (band.h - 80 - label.height) / 2;
  label.lines.forEach((line, i) =>
    ops.push({ kind: 'text', x: w - MARGIN, y: labelTop + i * label.lineHeight, text: line, font: label.font, color: t.bg, align: 'right' }),
  );
  y = band.y + band.h + 48;

  const eyebrow = oneLine(charges.length ? CARD_COPY.lowlights : CARD_COPY.lowlightsNone, { max: 34, min: 22, weight: 800, maxWidth: inner }, measure);
  y = pushLines(ops, eyebrow, MARGIN, y, t.ink) + 24;
  if (!charges.length) {
    pushLines(ops, fitText(CLEAN_LINE, { max: 64, min: 36, weight: 900, maxWidth: inner, maxLines: 2, lineHeight: 1.05, maxHeight: Math.max(40, limit - y) }, measure), MARGIN, y, t.ink);
    return ops;
  }

  // rows: rank, stat, and the title under it; they tighten, then the type steps down, then rows drop
  const LADDER: { stat: number; title: number; step: number }[] = [
    { stat: 60, title: 34, step: 150 },
    { stat: 52, title: 30, step: 128 },
    { stat: 46, title: 28, step: 110 },
    { stat: 40, title: 26, step: 96 },
    { stat: 34, title: 22, step: 80 },
  ];
  const content = (r: (typeof LADDER)[number]) => r.stat * 1.1 + 6 + r.title * 1.15;
  let rows = charges;
  let rung = LADDER[0];
  let step = rung.step;
  const need = (n: number, s: number) => (n - 1) * s + content(rung);
  for (const r of LADDER) {
    rung = r;
    step = r.step;
    if (rows.length > 1 && y + need(rows.length, step) > limit) step = Math.max(content(r) + 10, (limit - y - content(r)) / (rows.length - 1));
    if (y + need(rows.length, step) <= limit) break;
  }
  while (rows.length && y + need(rows.length, step) > limit) rows = rows.slice(0, -1);
  const sx = MARGIN + Math.round(rung.stat * 1.2);
  rows.forEach((c, i) => {
    const ry = y + i * step;
    ops.push({ kind: 'text', x: MARGIN, y: ry, text: String(c.rank), font: { size: rung.stat, weight: 900 }, color: t.ink, align: 'left' });
    const stat = statLine(c, rung.stat, Math.min(rung.stat, 26), 900, w - MARGIN - sx, measure);
    ops.push({ kind: 'text', x: sx, y: ry + (rung.stat - stat.font.size) / 2, text: stat.text, font: stat.font, color: t.ink, align: 'left' });
    const titleFont: Font = { size: rung.title, weight: 600 };
    const title = ellipsize(c.title, titleFont, w - MARGIN - sx, measure);
    if (title) ops.push({ kind: 'text', x: sx, y: ry + rung.stat * 1.1 + 6, text: title, font: titleFont, color: t.ink, align: 'left' });
  });
  return ops;
}

function offenseCard(data: ShareData, c: ShareCharge, t: CardTheme, measure: Measure): DrawOp[] {
  const { w, h } = CARD_SIZES.offense;
  const inner = w - 2 * MARGIN;
  const ops = background(w, h, t);
  ops.push({ kind: 'circle', x: w - 60, y: h - 140, r: 400, fill: t.deco, bleed: true });
  header(ops, data, w, t, 24, measure);
  let y = pushLines(ops, oneLine(lowlightEyebrow(c.rank, data.charges.length), { max: 30, min: 20, weight: 800, maxWidth: inner }, measure), MARGIN, 150, t.ink) + 18;
  y = pushLines(ops, fitText(c.title, { max: 64, min: 34, weight: 900, maxWidth: inner, maxLines: 2, lineHeight: 1.05 }, measure), MARGIN, y, t.ink) + 40;

  let bottom = sampleNote(ops, c.sample, h, t, 18);
  const footY = bottom - 30;
  let rightW = 0;
  if (data.handle) {
    const fit = oneLine(data.handle, { max: 26, min: 16, weight: 700, maxWidth: inner / 2 }, measure);
    pushLines(ops, fit, w - MARGIN, footY + 2, t.ink, 'right');
    rightW = measure(fit.lines[0], fit.font) + 28;
  }
  pushLines(ops, oneLine(`${CARD_COPY.filedUnder} ${data.persona.name}`, { max: 30, min: 18, weight: 800, maxWidth: inner - rightW }, measure), MARGIN, footY, t.ink);
  bottom = quoteBlock(ops, data.quote, footY - 28, w, 30, 20, t, measure) - 32;

  const shareFit = fitText(c.shareLine, { max: 40, min: 24, weight: 600, maxWidth: inner, maxLines: 3, lineHeight: 1.25 }, measure);
  const gap = 36;
  const statSpec = { max: 200, min: 72, weight: 900 as const, maxWidth: inner, maxLines: 2, lineHeight: 1.0, maxHeight: Math.max(48, bottom - y - shareFit.height - gap) };
  let stat = fitText(starred(c), statSpec, measure);
  // below 72 only rather than cutting a number off
  if (stat.lines.join(' ') !== starred(c)) stat = fitText(starred(c), { ...statSpec, max: 70, min: 40 }, measure);
  stat = keepStar(stat, c, inner, measure);
  y = pushLines(ops, stat, MARGIN, y, t.ink) + gap;
  const shareMax = bottom - y;
  const share = shareFit.height <= shareMax ? shareFit : fitText(c.shareLine, { max: 40, min: 20, weight: 600, maxWidth: inner, maxLines: 3, lineHeight: 1.25, maxHeight: Math.max(25, shareMax) }, measure);
  pushLines(ops, share, MARGIN, y, t.ink);
  return ops;
}

/** Card size for a selection (after falling back from a missing offense). */
export function cardSize(spec: ShareCardSpec, data: ShareData): { w: number; h: number } {
  return CARD_SIZES[resolveCard(spec, data).card];
}

/** The card's colours: one per persona, so all of one person's cards match. */
export function cardTheme(data: ShareData): CardTheme {
  return themeFor(data.persona.id);
}

export function layoutCard(spec: ShareCardSpec, data: ShareData, measure: Measure): DrawOp[] {
  const card = resolveCard(spec, data);
  const charges = chargesFor(card, data);
  const t = cardTheme(data);
  if (card.card === 'story') return storyCard(data, charges, t, measure);
  if (card.card === 'offense') return offenseCard(data, charges[0], t, measure);
  return summaryCard(data, charges, t, measure);
}

// ------------------------------------------------------------------ bounds

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Axis-aligned bounds of every leaf op, in card coordinates (groups rotated). */
export function opBounds(ops: readonly DrawOp[], measure: Measure): { op: DrawOp; box: Box; group?: DrawOp }[] {
  const out: { op: DrawOp; box: Box; group?: DrawOp }[] = [];
  const leaf = (op: DrawOp): Box | null => {
    if (op.kind === 'rect') return { x0: op.x, y0: op.y, x1: op.x + op.w, y1: op.y + op.h };
    if (op.kind === 'circle') return { x0: op.x - op.r, y0: op.y - op.r, x1: op.x + op.r, y1: op.y + op.r };
    if (op.kind === 'text') {
      const tw = measure(op.text, op.font);
      const x0 = op.align === 'left' ? op.x : op.align === 'right' ? op.x - tw : op.x - tw / 2;
      return { x0, y0: op.y, x1: x0 + tw, y1: op.y + op.font.size };
    }
    return null;
  };
  for (const op of ops) {
    if (op.kind !== 'group') {
      out.push({ op, box: leaf(op)! });
      continue;
    }
    const cos = Math.cos(op.rotate);
    const sin = Math.sin(op.rotate);
    for (const child of opBounds(op.ops, measure)) {
      const b = child.box;
      const pts = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([px, py]) => [op.x + px * cos - py * sin, op.y + px * sin + py * cos]);
      out.push({
        op: child.op,
        group: op,
        box: {
          x0: Math.min(...pts.map((p) => p[0])),
          y0: Math.min(...pts.map((p) => p[1])),
          x1: Math.max(...pts.map((p) => p[0])),
          y1: Math.max(...pts.map((p) => p[1])),
        },
      });
    }
  }
  return out;
}
