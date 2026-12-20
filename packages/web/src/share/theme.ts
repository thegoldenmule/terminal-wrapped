/**
 * Share card colours: one vivid background per card, picked from the persona, with one ink colour
 * that reads on it at 4.5:1 or better. Pure; no imports beyond types.
 */

import type { PersonaId } from '../api/types';

export interface CardTheme {
  name: string;
  /** full-bleed background */
  bg: string;
  /** every word on the card, except words on an `ink` badge, which use `bg` */
  ink: string;
  /** tonal shapes behind text: `bg` pushed away from `ink`, so contrast only goes up */
  deco: string;
}

const NEAR_BLACK = '#0b0f19';
const WHITE = '#ffffff';

function hex(h: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** a → b by t (0..1), as #rrggbb */
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return `#${x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('')}`;
}

/** WCAG relative luminance */
export function luminance(h: string): number {
  const [r, g, b] = hex(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21 */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

function theme(name: string, bg: string, ink: string): CardTheme {
  return { name, bg, ink, deco: mix(bg, ink === WHITE ? NEAR_BLACK : WHITE, 0.24) };
}

/** The deck's vivid palette, on near-black ink (white on violet). */
export const THEMES = {
  red: theme('red', '#ff3b5c', NEAR_BLACK),
  violet: theme('violet', '#7c3aed', WHITE),
  lime: theme('lime', '#c6f432', NEAR_BLACK),
  orange: theme('orange', '#ff7a1a', NEAR_BLACK),
  cyan: theme('cyan', '#22d3ee', NEAR_BLACK),
  pink: theme('pink', '#ff3da6', NEAR_BLACK),
} as const satisfies Record<string, CardTheme>;

export type ThemeName = keyof typeof THEMES;

/** One colour per persona, so every card one person makes matches. */
export const PERSONA_THEME: Record<PersonaId, ThemeName> = {
  outlaw: 'red',
  undertaker: 'violet',
  'rubber-stamp': 'lime',
  ghost: 'cyan',
  arsonist: 'orange',
  retraction: 'pink',
  'robot-manager': 'lime',
  'commit-poet': 'pink',
  vampire: 'violet',
  clean: 'cyan',
};

const ORDER = Object.keys(THEMES) as ThemeName[];

/** The persona's colour; an unknown id still gets a stable one from its characters. */
export function themeFor(personaId: string): CardTheme {
  const known = (PERSONA_THEME as Record<string, ThemeName | undefined>)[personaId];
  if (known) return THEMES[known];
  let h = 0;
  for (const ch of personaId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return THEMES[ORDER[h % ORDER.length]];
}
