/**
 * Where the page is: a deck slide (`#/7`, 1-based) or the "See everything" view (`#/all`, or an
 * offense deep link `#charge-{id}`, which opens that view at the offense). Pure (runs under node --test).
 */

export type Route = { view: 'deck'; slide: number } | { view: 'all' };

/** null = no route in the hash (start of the deck). */
export function parseHash(hash: string): Route | null {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  if (h === '') return null;
  if (h === '/all' || h.startsWith('charge-')) return { view: 'all' };
  const m = /^\/(\d{1,4})$/.exec(h);
  if (m) return { view: 'deck', slide: Math.max(1, Number(m[1])) };
  return null;
}

/** `?slide=N` (dev only): the first slide when the hash names none. */
export function slideParam(search: string): number | null {
  const raw = new URLSearchParams(search).get('slide');
  if (raw === null || !/^\d{1,4}$/.test(raw)) return null;
  return Math.max(1, Number(raw));
}

export function slideHash(n: number): string {
  return `#/${n}`;
}

export const ALL_HASH = '#/all';

/** 1-based slide number clamped into 1..count (count 0 → 1). */
export function clampSlide(n: number, count: number): number {
  return Math.min(Math.max(1, Math.round(n)), Math.max(1, count));
}
