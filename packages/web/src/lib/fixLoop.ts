/**
 * The fix loop on the In Writing slide: which of the loop's fixes are shown, the time between them,
 * and the line that goes from the last back to the first. Pure; type imports only (runs under
 * node --test).
 */

import type { LoopStep } from '../api/types';
import type { OffenseThemeId } from './themes';

/** The theme this slide is for; the loop leads it whatever its rank (`lead` in themes.ts). */
export const FIX_LOOP_THEME_ID: OffenseThemeId = 'in-writing';

/** Fixes that fit without scrolling. */
export const FIXES_SHOWN = { large: 6, small: 4 } as const;

export type LoopRow =
  /** `scope` is the "fix(api):" in front, shown quieter, "fix(…):" when the row above has the same; `after` is the time since that row */
  | { kind: 'fix'; id: number; scope: string; text: string; after?: string }
  | { kind: 'more'; text: string };

const SCOPE = /^(\w+(?:\([^)]*\))?!?:)\s+(.+)$/;

/** "6 min later"; undefined when either time is missing or they are out of order. */
export function laterBy(from: string | undefined, to: string | undefined): string | undefined {
  const ms = Date.parse(to ?? '') - Date.parse(from ?? '');
  if (!(ms >= 0)) return undefined;
  return `${Math.max(1, Math.round(ms / 60_000))} min later`;
}

/**
 * At most `max` fixes, first and last always among them, and in the middle how many are left out.
 * `count` is the loop's true length: `loop` itself may already miss its middle.
 */
export function loopRows(loop: readonly LoopStep[], count: number, max: number): LoopRow[] {
  const total = Math.max(count, loop.length);
  const cut = loop.length < total || loop.length > max;
  const shown = Math.min(loop.length, max);
  const head = cut ? Math.ceil(shown / 2) : loop.length;
  const tail = cut ? shown - head : 0;
  const fix = (i: number, follows: boolean): LoopRow => {
    const m = SCOPE.exec(loop[i].title);
    const after = follows ? laterBy(loop[i - 1].at, loop[i].at) : undefined;
    return { kind: 'fix', id: i, scope: m?.[1] ?? '', text: m?.[2] ?? loop[i].title, ...(after ? { after } : {}) };
  };
  const rows = Array.from({ length: head }, (_, i) => fix(i, i > 0));
  if (!cut) return shortenScopes(rows);
  const left = total - shown;
  rows.push({ kind: 'more', text: `…${left} more ${left === 1 ? 'fix' : 'fixes'}…` });
  for (let i = loop.length - tail; i < loop.length; i++) rows.push(fix(i, i > loop.length - tail));
  return shortenScopes(rows);
}

/** The same scope on every row would take the room the subjects need. */
function shortenScopes(rows: LoopRow[]): LoopRow[] {
  let last = '';
  return rows.map((r) => {
    if (r.kind !== 'fix') return r;
    const same = r.scope === last;
    last = r.scope;
    return same ? { ...r, scope: r.scope.replace(/\([^)]+\)/, '(…)') } : r;
  });
}

/** The way back: out of the last fix, up the side and into the first. An SVG path, rounded corners. */
export function returnPath(x: number, side: number, top: number, bottom: number, gap: number): string {
  const r = Math.max(0, Math.min(10, x - side, (bottom - top) / 2));
  return `M${x} ${bottom} H${side + r} Q${side} ${bottom} ${side} ${bottom - r} V${top + r} Q${side} ${top} ${side + r} ${top} H${x - gap}`;
}
