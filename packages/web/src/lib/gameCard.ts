/**
 * The Reveal's game card: which emblem, colour, rarity and name layout a persona gets. Pure; the
 * look itself is in components/deck/ClassCard.tsx and styles/classCard.css.
 */

import type { PersonaId } from '../api/types';
import { themeFor } from '../share/theme.ts';

export type EmblemId = PersonaId | 'generic';

const EMBLEMS: Record<PersonaId, true> = {
  outlaw: true,
  undertaker: true,
  'rubber-stamp': true,
  ghost: true,
  arsonist: true,
  retraction: true,
  'robot-manager': true,
  'commit-poet': true,
  vampire: true,
  clean: true,
};

/** The card's art. An id this build doesn't know (a newer CLI) gets the generic one. */
export function emblemFor(personaId: string): EmblemId {
  return Object.hasOwn(EMBLEMS, personaId) ? (personaId as PersonaId) : 'generic';
}

/** The art's background, the same colour as the persona's share cards. */
export function classColour(personaId: string): string {
  return themeFor(personaId).bg;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

/** Same bands as the CLI's shame labels, which are what the card prints. */
export function rarityFor(score: number): Rarity {
  if (score < 15) return 'common';
  if (score < 40) return 'uncommon';
  if (score < 70) return 'rare';
  return 'legendary';
}

/** The plate behind the rarity label, solid so the foil never runs under the text. */
export const RARITY_PLATE: Record<Rarity, string> = {
  common: '#c3c3cd',
  uncommon: '#e9a267',
  rare: '#a5d4ff',
  legendary: '#ffd23f',
};

/** The card's text panel, its text, and the most the foil under the text may lighten the panel. */
export const CARD_PANEL = '#150c26';
export const CARD_TEXT = '#ffffff';
export const CARD_MUTED = '#d5cbe8';
export const CARD_INK = '#0c0c10';
export const PANEL_FOIL = 'rgba(255, 255, 255, 0.12)';

export interface CardName {
  /** "The", set small above the rest */
  lead?: string;
  /** the class itself, on one or two lines */
  lines: string[];
  /** font size, in % of the card's width */
  size: number;
}

/** Longer than this and the name takes two lines. */
const ONE_LINE_MAX = 10;
/** The name's width, in % of the card's; a heavy capital is about 0.7 of the font size wide. */
const NAME_WIDTH = 84;
const CAPITAL = 0.74;
const SIZE_MAX = 19;
const SIZE_MAX_TWO_LINES = 15;

/** Breaks the name where the longer line is shortest, then sizes it so that line fills the card. */
export function cardName(name: string): CardName {
  const [, lead, rest] = /^(?:(The)\s+)?(.+)$/i.exec(name.trim()) ?? [undefined, undefined, name];
  const words = rest.split(/\s+/);
  let lines = [words.join(' ')];
  if (lines[0].length > ONE_LINE_MAX) {
    for (let i = 1; i < words.length; i++) {
      const split = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      if (longest(split) < longest(lines)) lines = split;
    }
  }
  const size = Math.min(lines.length > 1 ? SIZE_MAX_TWO_LINES : SIZE_MAX, NAME_WIDTH / (longest(lines) * CAPITAL));
  return { ...(lead ? { lead } : {}), lines, size: Math.round(size * 10) / 10 };
}

const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length));

/** Keeps "--force" in one piece (word joiners after the hyphens). */
export function unbroken(text: string): string {
  return text.replaceAll('--', '-\u2060-\u2060');
}
