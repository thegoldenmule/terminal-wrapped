/**
 * The deck: which slides exist, in which order, with which colour. Pure; type imports only
 * (runs under node --test).
 *
 * Order (a slide appears only when its data exists):
 *   cold open → Episodes → The Announcement →
 *   up to 3 Claude slides (poster, chat, terminal; minus PARKED_SIGHTINGS), the misspellings after
 *   the first → the offense section: solo jokes (blink-merge; cowboy-merge is in PARKED_SOLOS) interleaved with the themed slides (or Suspiciously Clean)
 *   → The Reveal → its badges (the same card, turned over) → Share.
 * Without GitHub: cold open → "Nothing to make fun of yet" → Claude slides.
 *
 * Every slide takes the next colour of the cycle (the Claude slides share one); the cold open and
 * share are always ink, and so are the misspellings (never next to either). Vibe Coding Best Practices is always red, and then no other slide is.
 * The Graveyard is always night and The Reveal always arena; neither is in the cycle.
 */

import type { Basis, GitHubShameId, GitHubStats, Misspelling, ShameItem, Sighting, SightingType, StoryBeat, Testimony } from '../api/types';
import { announcement, plainText, type Announcement } from './announcement.ts';
import { badgesFor } from './badges.ts';
import type { SpineMark } from './calendar.ts';
import { badgesHeading, COPY, revealHeading } from './copy.ts';
import { GRAVEYARD_COLOUR, GRAVEYARD_THEME_ID, graveyardHeading, tombstones } from './graveyard.ts';
import { cycleTheme, type ThemeName } from './palette.ts';
import { PRACTICES_COLOUR, PRACTICES_THEME_ID } from './practices.ts';
import { offenseSection, UNSHOWN_BEATS, type AlsoLine, type OffenseThemeDef } from './themes.ts';
import { MISSPELLINGS_MIN } from './wordCloud.ts';

interface Base {
  /** stable across renders; the React key and the slide's DOM marker */
  key: string;
  theme: ThemeName;
  /**
   * Slides next to each other with the same `frame` stay mounted as one, so going between them is a
   * change of state and not of slide: The Reveal and its badges are the two sides of one card.
   */
  frame?: string;
  /** plain text, announced on change: "Slide 7 of 14: {heading}" */
  heading: string;
}

/** How a Claude slide looks, by position, so neighbouring Claude slides never look alike. */
export type ClaudeLayout = 'poster' | 'chat' | 'terminal';
export const CLAUDE_LAYOUTS: readonly ClaudeLayout[] = ['poster', 'chat', 'terminal'];

export type Slide = Base &
  (
    | { kind: 'intro' }
    | { kind: 'connect' }
    | { kind: 'episodes'; basis: Basis }
    | { kind: 'announcement'; post: Announcement }
    | { kind: 'sighting'; sighting: Sighting; layout: ClaudeLayout }
    | { kind: 'misspellings'; words: Misspelling[] }
    | { kind: 'solo'; item: ShameItem }
    | { kind: 'solo-beat'; beat: StoryBeat }
    | { kind: 'offense-theme'; def: OffenseThemeDef; hero: ShameItem; also: AlsoLine[] }
    | { kind: 'graveyard'; stones: ShameItem[] }
    | { kind: 'clean' }
    | { kind: 'reveal' }
    | { kind: 'badges' }
    | { kind: 'share' }
  );

export type SlideKind = Slide['kind'];

export interface DeckInput {
  github?: GitHubStats;
  testimony?: Testimony;
}

/** At most this many Claude slides, one per layout; later sightings are not shown in the deck. */
export const CLAUDE_SLIDES_MAX = CLAUDE_LAYOUTS.length;

/**
 * Sightings with no slide for now: the owner parked Minimum Viable Management on 2026-12-21. Its
 * place stays empty (no later sighting moves up, the others keep their layouts). Empty this list to
 * bring it back; the slide itself is still in ClaudeSlides.tsx. See everything still shows it.
 */
export const PARKED_SIGHTINGS: readonly SightingType[] = ['minimum-viable-management'];

/**
 * Solo jokes with no slide for now: the owner parked cowboy-merge ("n unreviewed self-merges") on
 * 2026-12-21, as The Announcement already leads with that number. Its place stays empty: the other
 * slides keep their order and colours. Empty this list to bring it back; the slide itself is still
 * SoloSlide in OffenseSlides.tsx. The offense is still a badge, in the score and on See everything.
 */
export const PARKED_SOLOS: readonly GitHubShameId[] = ['cowboy-merge'];

export function buildSlides({ github, testimony }: DeckInput): Slide[] {
  const slides: Slide[] = [];
  let chapter = 0;
  /** a colour one slide always takes, so no other slide gets it */
  let reserved: ThemeName | null = null;
  const nextTheme = () => {
    const t = cycleTheme(chapter++);
    return t === reserved ? cycleTheme(chapter++) : t;
  };

  slides.push({
    key: 'intro',
    kind: 'intro',
    theme: 'ink',
    heading: github ? `GitHub Wrapped ${github.meta.period.label}` : 'GitHub Wrapped',
  });

  if (!github) {
    slides.push({ key: 'connect', kind: 'connect', theme: nextTheme(), heading: COPY.noGitHubTitle });
    pushClaude(slides, testimony, nextTheme);
    return slides;
  }

  const { story, shame } = github;
  const section = offenseSection(github);
  const isPractices = (e: (typeof section)[number]) => e.type === 'theme' && e.def.id === PRACTICES_THEME_ID;
  if (section.some(isPractices)) reserved = PRACTICES_COLOUR;

  slides.push({ key: 'episodes', kind: 'episodes', theme: nextTheme(), heading: story.opening.headline, basis: story.opening.basis });

  const post = announcement(github);
  if (post) slides.push({ key: 'announcement', kind: 'announcement', theme: nextTheme(), heading: plainText(post.intro), post });

  pushClaude(slides, testimony, nextTheme);

  for (const e of section) {
    if (e.type === 'theme' && e.def.id === GRAVEYARD_THEME_ID) {
      const stones = tombstones(shame.items);
      slides.push({ key: `theme-${e.def.id}`, kind: 'graveyard', theme: GRAVEYARD_COLOUR, heading: graveyardHeading(stones), stones });
      continue;
    }
    const theme = isPractices(e) ? PRACTICES_COLOUR : nextTheme();
    if (e.type === 'solo' && e.kind === 'offense' && PARKED_SOLOS.includes(e.item.id)) continue;
    if (e.type === 'theme') {
      const heading = isPractices(e) ? COPY.practicesHeading(github.meta.period.label) : e.hero.shareLine;
      slides.push({ key: `theme-${e.def.id}`, kind: 'offense-theme', theme, heading, def: e.def, hero: e.hero, also: e.also });
    } else if (e.kind === 'offense') {
      slides.push({ key: `solo-${e.item.id}`, kind: 'solo', theme, heading: plainText(e.item.stat), item: e.item });
    } else {
      slides.push({ key: `solo-${e.beat.id}`, kind: 'solo-beat', theme, heading: COPY.blinkTitle, beat: e.beat });
    }
  }
  // an offense without a slide (ai-coauthor, lgtm-huge, …) is still something to report
  if (section.length === 0 && shame.items.length === 0) {
    slides.push({ key: 'clean', kind: 'clean', theme: nextTheme(), heading: `${COPY.cleanTitle} ${COPY.cleanKicker}` });
  }

  slides.push({ key: 'reveal', kind: 'reveal', theme: 'arena', heading: revealHeading(shame.persona.name) });
  const badges = badgesFor(github, testimony).length;
  if (badges > 0) slides.push({ key: 'badges', frame: 'reveal', kind: 'badges', theme: 'arena', heading: badgesHeading(badges) });
  slides.push({ key: 'share', kind: 'share', theme: 'ink', heading: COPY.shareHeading });
  return slides;
}

/**
 * The Claude slides: the first three sightings, laid out poster, chat, terminal in that order, then the
 * parked ones left out. The misspellings come after the first of them, or on their own without any.
 */
function pushClaude(slides: Slide[], testimony: Testimony | undefined, nextTheme: () => ThemeName): void {
  const shown = (testimony?.sightings ?? [])
    .slice(0, CLAUDE_SLIDES_MAX)
    .map((sighting, i) => ({ sighting, layout: CLAUDE_LAYOUTS[i] }))
    .filter(({ sighting }) => !PARKED_SIGHTINGS.includes(sighting.type));
  const theme = shown.length > 0 ? nextTheme() : 'ink';
  const claude = shown.map(({ sighting, layout }): Slide => (
    { key: `sighting-${sighting.type}`, kind: 'sighting', theme, heading: sighting.title, sighting, layout }
  ));
  const words = testimony?.misspellings ?? [];
  if (words.length >= MISSPELLINGS_MIN) {
    const heading = `${COPY.misspellingsTitle} ${COPY.misspellingsLine}`;
    claude.splice(1, 0, { key: 'misspellings', kind: 'misspellings', theme: 'ink', heading, words });
  }
  slides.push(...claude);
}

/** 1-based number of the first slide of a kind, or null. */
export function slideNumberOf(slides: Slide[], kind: SlideKind): number | null {
  const i = slides.findIndex((s) => s.kind === kind);
  return i < 0 ? null : i + 1;
}

const WIDE = new Set<SlideKind>(['share', 'misspellings', 'episodes', 'offense-theme', 'solo', 'solo-beat']);

/** Its content gets the wider column. */
export function isWide(slide: Pick<Slide, 'kind'>): boolean {
  return WIDE.has(slide.kind);
}

/** The React key of the mounted slide: neighbours that share a frame share it. */
export function frameOf(slide: Pick<Slide, 'key' | 'frame'>): string {
  return slide.frame ?? slide.key;
}

/** DOM id of a slide's heading. */
export function headingIdFor(slide: Pick<Slide, 'key'>): string {
  return `slide-${slide.key}-heading`;
}

/**
 * Numbered calendar marks for See everything: one per shown full beat that marks days, in story
 * order. Without a calendar there is nothing to point at, so no beat gets a number.
 */
export function storyMarks(github: GitHubStats): { marks: SpineMark[]; byBeat: Map<string, number> } {
  const marks: SpineMark[] = [];
  const byBeat = new Map<string, number>();
  if (github.calendar.length === 0) return { marks, byBeat };
  for (const act of github.story.acts) {
    for (const beat of act.beats) {
      if (beat.kind === 'full' && beat.mark && !UNSHOWN_BEATS.has(beat.id)) {
        const n = marks.length + 1;
        marks.push({ n, from: beat.mark.from, to: beat.mark.to, label: beat.headline });
        byBeat.set(beat.id, n);
      }
    }
  }
  return { marks, byBeat };
}
