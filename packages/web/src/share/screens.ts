/**
 * What can be shared: every slide of the user's deck but the cold open and Share itself, in deck
 * order, then the highlights card. Their names, and the text copied with each. Pure (runs under
 * node --test).
 */

import type { GitHubShameId } from '../api/types';
import { chiefMourned } from '../lib/graveyard.ts';
import { PRACTICES_THEME_ID } from '../lib/practices.ts';
import type { Slide } from '../lib/slides';
import { labelSlug, postText, shareFilename, shareText, starred, type ShareData } from './data.ts';
import type { ShareChoice } from './types';

const NOT_SHARED = new Set<Slide['kind']>(['intro', 'connect', 'share']);

export function sharedSlides(slides: readonly Slide[]): Slide[] {
  return slides.filter((s) => !NOT_SHARED.has(s.kind));
}

/** The slideshow's pages: the same slides, opened by the cold open. */
export function slideshowSlides(slides: readonly Slide[]): Slide[] {
  return slides.filter((s) => s.kind === 'intro' || !NOT_SHARED.has(s.kind));
}

/** The Reveal, for as long as nothing else was asked for. */
export const FIRST_CHOICE: ShareChoice = { card: 'slide', key: 'reveal' };

export function choiceId(c: ShareChoice): string {
  return c.card === 'slide' ? c.key : c.card === 'offense' ? `card-${c.chargeId}` : 'highlights';
}

/** The offense a slide leads with, if it is about any. */
export function ledBy(slide: Slide): GitHubShameId | null {
  if (slide.kind === 'solo') return slide.item.id;
  if (slide.kind === 'offense-theme') return slide.hero.id;
  if (slide.kind === 'graveyard') return chiefMourned(slide.stones).id;
  return null;
}

/** "Brag about this" on See everything: the slide that leads with the offense, or else its card. */
export function choiceForOffense(slides: readonly Slide[], chargeId: GitHubShameId): ShareChoice {
  const slide = slides.find((s) => ledBy(s) === chargeId || (s.kind === 'graveyard' && s.stones.some((i) => i.id === chargeId)));
  return slide ? { card: 'slide', key: slide.key } : { card: 'offense', chargeId };
}

/** A few words: what a thumbnail is called. */
export function slideName(slide: Slide): string {
  switch (slide.kind) {
    case 'episodes':
      return 'Episodes';
    case 'announcement':
      return 'The Announcement';
    case 'misspellings':
      return 'Your misspellings';
    case 'solo':
      return slide.item.title;
    case 'offense-theme':
      return slide.def.name;
    case 'graveyard':
      return 'The Graveyard';
    case 'clean':
      return 'Nothing to report';
    case 'reveal':
      return 'Your class';
    case 'badges':
      return 'Your badges';
    default:
      return slide.heading;
  }
}

export function choiceName(c: ShareChoice, slides: readonly Slide[], data: ShareData): string {
  if (c.card === 'summary') return 'The highlights';
  if (c.card === 'offense') return data.charges.find((x) => x.id === c.chargeId)?.title ?? 'The highlights';
  const slide = slides.find((s) => s.key === c.key);
  return slide ? slideName(slide) : 'The highlights';
}

/** What the post brags about: the slide's heading, and its share line where there is one. */
function boast(slide: Slide): { lines: string[]; sample: boolean } {
  // a sentence's * goes before its full stop, which postText puts back
  const of = (item: { stat: string; basis: string }) => starred({ stat: item.stat.replace(/\.$/, ''), sample: item.basis === 'sample' });
  switch (slide.kind) {
    case 'solo':
      return { lines: [of(slide.item), slide.item.shareLine], sample: slide.item.basis === 'sample' };
    case 'offense-theme':
      if (slide.def.id === PRACTICES_THEME_ID) return { lines: [slide.heading, slide.hero.shareLine], sample: false };
      return { lines: [of(slide.hero), slide.hero.shareLine], sample: slide.hero.basis === 'sample' };
    case 'graveyard': {
      return { lines: [slide.stones.map(of).join(', '), chiefMourned(slide.stones).shareLine], sample: slide.stones.some((i) => i.basis === 'sample') };
    }
    case 'solo-beat':
      return { lines: [slide.heading, of({ stat: slide.beat.headline, basis: slide.beat.basis })], sample: slide.beat.basis === 'sample' };
    case 'episodes':
      return { lines: [of({ stat: slide.heading, basis: slide.basis })], sample: slide.basis === 'sample' };
    default:
      return { lines: [slide.heading], sample: false };
  }
}

/** The copied text. No repo name and no quote in any of it: headings, stats and share lines have none. */
export function choiceText(c: ShareChoice, slides: readonly Slide[], data: ShareData): string {
  if (c.card !== 'slide') return shareText(c, data);
  const slide = slides.find((s) => s.key === c.key);
  // The Reveal is the person, and so is the highlights card
  if (!slide || slide.kind === 'reveal') return shareText({ card: 'summary' }, data);
  const { lines, sample } = boast(slide);
  const [first, ...rest] = lines;
  return postText(data, [`Humbled to announce: ${first.replace(/^Your\b/, 'my').replace(/:$/, '')}`, ...rest], sample);
}

/** github-wrapped-2026-the-graveyard.png */
export function choiceFilename(c: ShareChoice, slides: readonly Slide[], data: ShareData): string {
  if (c.card !== 'slide') return shareFilename(c, data);
  return `github-wrapped-${labelSlug(data.label)}-${labelSlug(choiceName(c, slides, data))}.png`;
}
