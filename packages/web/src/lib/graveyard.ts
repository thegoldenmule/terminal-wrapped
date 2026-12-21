/**
 * The Graveyard slide: which offenses get a tombstone, what is engraved on each and how big, and the
 * scene's colours. Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, ShameItem } from '../api/types';
import { splitStat } from './charges.ts';
import type { ThemeName } from './palette';
import type { OffenseThemeId } from './themes';

/** The theme that gets the tombstones, and the colour it always takes (no other slide does). */
export const GRAVEYARD_THEME_ID: OffenseThemeId = 'graveyard';
export const GRAVEYARD_COLOUR: ThemeName = 'night';

/** These always get a stone, in this order, left to right. */
export const STONES: readonly GitHubShameId[] = ['ghost-towns', 'stale-prs', 'ignored-reviews'];
/** Without any of those, the best-ranked of these stand in, at most STAND_INS_MAX. */
export const STAND_INS: readonly GitHubShameId[] = ['draft-forever', 'left-to-die', 'abandoned-new-repos'];
export const STAND_INS_MAX = 2;

/** The offenses to bury, in stone order: one to three, or none when the graveyard is empty. */
export function tombstones(items: readonly ShameItem[]): ShameItem[] {
  const main = STONES.map((id) => items.find((i) => i.id === id)).filter((i): i is ShameItem => !!i);
  if (main.length > 0) return main;
  return items
    .filter((i) => STAND_INS.includes(i.id))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, STAND_INS_MAX);
}

/** The stone "Brag about this" shares: the best-ranked one. */
export function chiefMourned(stones: readonly ShameItem[]): ShameItem {
  return stones.reduce((best, i) => (i.rank < best.rank ? i : best));
}

/** The slide's plain-text heading: "12 ghost repos, 4 PRs rotting". */
export function graveyardHeading(stones: readonly ShameItem[]): string {
  return stones.map((i) => i.stat).join(', ');
}

export interface Engraving {
  /** "1,234"; empty when the stat has no leading number */
  lead: string;
  /** "ghost repos" */
  words: string;
  /** Font sizes, in % of the stone's width, that fit the flat of the stone. */
  leadSize: number;
  wordsSize: number;
}

/** The flat of the stone, in % of its width: less for the number, up where the stone narrows. */
const LEAD_FACE = 70;
const WORDS_FACE = 76;
/** Average advance of the system sans at its blackest, in em: digits (tightly tracked), lowercase. */
const DIGIT_EM = 0.62;
const LETTER_EM = 0.62;

/** What to engrave, sized so the number and the longest word fit the stone whatever they are. */
export function engraving(stat: string): Engraving {
  const { lead, rest } = splitStat(stat);
  const words = rest.split(/\s+/).filter(Boolean);
  const longest = Math.max(1, ...words.map((w) => w.length));
  // punctuation is about half a digit wide
  const digits = [...lead].reduce((n, c) => n + (/[.,]/.test(c) ? 0.5 : 1), 0);
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    lead,
    words: words.join(' '),
    leadSize: round(Math.min(52, LEAD_FACE / (Math.max(1, digits) * DIGIT_EM))),
    // up to two words stand one per line; more need smaller letters to stay on the stone
    wordsSize: round(Math.min(words.length > 2 ? 12 : 16.5, WORDS_FACE / (longest * LETTER_EM))),
  };
}

/** The scene on the night sky (THEMES.night). The engraving is ≥ 4.5:1 on the stone, the footnote on the ground. */
export const GRAVE_COLOURS = {
  stone: '#cdc6e3',
  /** the stone's thickness, and the cracks and inner border */
  edge: '#8b80b5',
  engraving: '#1d1238',
  /** the lit lower lip of the engraved letters */
  lip: '#f3efff',
  hill: '#1b0b4a',
  ground: '#0c0c10',
  moon: '#ffd23f',
  crater: '#eab71f',
  ghost: '#ffffff',
} as const;
