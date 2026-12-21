/**
 * The badges on the back of The Reveal's card: one per offense, in rank order, plus one for the
 * misspellings when they have a slide. What each says, its icon and metal, how the grid fits the card
 * and where Back goes. Pure; the look is in components/deck/BadgeSide.tsx and styles/classCard.css.
 */

import type { ChargeTier, GitHubShameId, GitHubStats, Testimony } from '../api/types';
import { chargeAnchorId, rankLabel } from './charges.ts';
import { COPY } from './copy.ts';
import { MISSPELLINGS_MIN } from './slides.ts';

/** `generic` is for an offense this build doesn't know (a newer CLI); `spelling` for the misspellings. */
export type BadgeIconId = GitHubShameId | 'generic' | 'spelling';

const VIOLET = '#8b4dff';
const LIME = '#b9ec2a';
const ORANGE = '#ff8a2b';
const CYAN = '#35d3ee';
const PINK = '#ff6fb1';
const RED = '#ee3550';
const YELLOW = '#ffd84a';
const NIGHT = '#2c3a8c';
const MINT = '#5fe3a8';

/** Behind each icon: a colour its drawing stands out on. */
const FIELDS: Record<BadgeIconId, string> = {
  'cowboy-merge': CYAN,
  'force-pushes': YELLOW,
  'admin-merges': VIOLET,
  'friday-merges': ORANGE,
  'ghost-towns': VIOLET,
  'stale-prs': NIGHT,
  'draft-forever': MINT,
  'left-to-die': CYAN,
  'abandoned-new-repos': PINK,
  'rubber-stamp': LIME,
  'lgtm-huge': PINK,
  'approved-then-reverted': YELLOW,
  'bot-babysitter': PINK,
  'terminal-approvals': MINT,
  'ignored-reviews': LIME,
  'ghosted-issues': CYAN,
  'merged-red': CYAN,
  reverted: ORANGE,
  'red-pr-rate': LIME,
  'fix-spiral': VIOLET,
  'ci-babysitter': ORANGE,
  'self-revert': CYAN,
  concessions: RED,
  'changes-requested': MINT,
  'rejected-issues': ORANGE,
  'ai-coauthor': LIME,
  'commit-crimes': ORANGE,
  typos: MINT,
  temper: YELLOW,
  'late-night': NIGHT,
  generic: NIGHT,
  spelling: CYAN,
};

export function badgeIconFor(offenseId: string): BadgeIconId {
  return Object.hasOwn(FIELDS, offenseId) ? (offenseId as BadgeIconId) : 'generic';
}

/** `sticker` is the misspellings badge: not an offense, so no metal and no rank. */
export type BadgeMetal = 'gold' | 'silver' | 'bronze' | 'sticker';

const METALS: Record<ChargeTier, BadgeMetal> = { count: 'gold', charge: 'silver', misdemeanor: 'bronze' };

/** The rank plate, one flat colour per metal, its text in the card's ink (≥ 4.5:1). */
export const METAL_PLATE: Record<BadgeMetal, string> = {
  gold: '#ffd23f',
  silver: '#dbe2ef',
  bronze: '#e9a267',
  sticker: '#ffffff',
};

export interface Badge {
  key: string;
  icon: BadgeIconId;
  field: string;
  metal: BadgeMetal;
  /** on the badge itself: "#4" */
  tag: string;
  title: string;
  /** over the title once it is opened: "Rank #4 of 17" */
  rank: string;
  /** what a screen reader calls it: "Cowboy Merger, rank 4 of 17" */
  name: string;
  /** absent for the misspellings: that slide shows no count either */
  stat?: string;
  /** the stat gets a *, and the sample note goes under it */
  sampled: boolean;
  /** the joke */
  line: string;
  /** the offense on See everything */
  href?: string;
}

/** Best first. Empty for a clean year without misspellings, and then the card has no back to turn to. */
export function badgesFor(github: Pick<GitHubStats, 'shame'>, testimony?: Pick<Testimony, 'misspellings'>): Badge[] {
  const items = [...github.shame.items].sort((a, b) => a.rank - b.rank);
  // no offenses at all: "Suspiciously Clean" keeps its card as it is
  if (items.length === 0) return [];
  const badges = items.map((item): Badge => {
    const icon = badgeIconFor(item.id);
    return {
      key: item.id,
      icon,
      field: FIELDS[icon],
      metal: METALS[item.tier] ?? 'bronze',
      tag: rankLabel(item.rank),
      title: item.title,
      rank: `Rank ${rankLabel(item.rank)} of ${items.length}`,
      name: `${item.title}, rank ${item.rank} of ${items.length}`,
      stat: item.stat,
      sampled: item.basis === 'sample' && !!item.footnote,
      line: item.shareLine,
      href: `#${chargeAnchorId(item.id)}`,
    };
  });
  if ((testimony?.misspellings?.length ?? 0) >= MISSPELLINGS_MIN) {
    badges.push({
      key: 'misspellings',
      icon: 'spelling',
      field: FIELDS.spelling,
      metal: 'sticker',
      tag: 'sp?',
      title: COPY.achievementName,
      rank: COPY.achievementUnlocked,
      name: `${COPY.achievementName}, bonus badge`,
      sampled: false,
      line: COPY.misspellingsLine,
    });
  }
  return badges;
}

/** A badge is never a smaller target than this, and one on its own is never bigger than this. */
export const BADGE_MIN_PX = 44;
export const BADGE_MAX_PX = 260;

export interface BadgeGrid {
  columns: number;
  /** the side of a badge's square, in px */
  cell: number;
  /** between rows, in px: some of the height that is left over */
  gap: number;
}

/** The grid with the largest square cells that hold `count` badges in the box. */
export function badgeGrid(count: number, width: number, height: number): BadgeGrid {
  let best = { columns: 1, cell: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const cell = Math.floor(Math.min(width / columns, height / Math.ceil(count / columns), BADGE_MAX_PX));
    // on a tie the fuller grid, which is the wider one
    if (cell >= best.cell) best = { columns, cell };
  }
  if (best.cell >= BADGE_MIN_PX) {
    const rows = Math.ceil(count / best.columns);
    const gap = rows > 1 ? Math.floor(Math.min(best.cell / 5, (height - rows * best.cell) / (rows - 1))) : 0;
    return { ...best, gap };
  }
  // a box too small for them all: as many to a row as fit, and the rows run on
  return { columns: Math.max(1, Math.floor(width / BADGE_MIN_PX)), cell: BADGE_MIN_PX, gap: 0 };
}

/** Where an arrow key goes from badge `at` (-1: none yet), or null when the key does nothing here. */
export function badgeAfterKey(key: string, at: number, count: number, columns: number): number | null {
  const last = count - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[key];
  if (by === undefined) return null;
  if (at < 0) return 0;
  return at + by < 0 || at + by > last ? at : at + by;
}

/** Which side is up, and on the badge side, the badge that is open. */
export type CardView = { side: 'class' } | { side: 'badges'; open: number | null };
export const CLASS_SIDE: CardView = { side: 'class' };
export const BADGE_SIDE: CardView = { side: 'badges', open: null };

/** Escape, or a click on the card: closes the open badge first, then turns the card back. */
export function stepBack(view: CardView): CardView {
  return view.side === 'badges' && view.open !== null ? BADGE_SIDE : CLASS_SIDE;
}

/** The next or previous badge, going round. */
export function stepBadge(open: number, by: number, count: number): number {
  return (open + by + count) % count;
}
