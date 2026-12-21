/**
 * The Byline's bar: the share of your commits that credit the AI versus the share that don't,
 * from `metric.value` as given (clamped to 0–100) and its complement. No rounding up, no drama:
 * 71 is 71 / 29. Pure; no imports.
 */

/** Below this share (in %) a segment is too narrow for its label, which then sits outside it. */
export const LABEL_INSIDE_MIN = 28;

export interface BylineSegment {
  /** 0–100, the segment's width in % */
  share: number;
  /** "71%" */
  text: string;
  /** label inside the segment, else just outside it with a tick */
  inside: boolean;
}

export interface BylineSplit {
  ai: BylineSegment;
  you: BylineSegment;
}

/** 71 → "71", 71.43 → "71.4" */
function shareText(n: number): string {
  return `${String(Math.round(n * 10) / 10)}%`;
}

function segment(share: number): BylineSegment {
  return { share, text: shareText(share), inside: share >= LABEL_INSIDE_MIN };
}

/** `value` is the % of commits that credit the AI. Not a number → 0. */
export function bylineSplit(value: number): BylineSplit {
  const ai = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return { ai: segment(ai), you: segment(100 - ai) };
}

/** The bar's text alternative: "71% of your commits credit Claude, 29% don't". */
export function bylineAlt(name: string, split: BylineSplit): string {
  return `${split.ai.text} of your commits credit ${name}, ${split.you.text} don't`;
}

/** The muted caption under the bar. */
export function bylineCaption(name: string): string {
  return `Share of your commits that credit ${name}`;
}
