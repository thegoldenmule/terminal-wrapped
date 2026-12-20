/**
 * The deck: which slides exist, in which order, with which colour. Pure; type imports only
 * (runs under node --test).
 *
 * Order (absent data skips its slides):
 *   intro → opening → calendar → one slide per full story beat → Claude intro + sightings →
 *   offenses intro + ranks 1–3 + the rest (or "Squeaky clean") → score → personality → share.
 * Without GitHub: intro → "connect GitHub" → Claude slides.
 *
 * Each chapter takes the next colour of the cycle; the intro, calendar and share are always ink.
 * Every one of the three top offenses is its own chapter, so each gets its own colour.
 */

import type { GitHubStats, ShameItem, Sighting, SightingType, StoryAct, StoryBeat, Testimony } from '../api/types';
import type { SpineMark } from './calendar.ts';
import { cycleTheme, type ThemeName } from './palette.ts';

interface Base {
  /** stable across renders; the React key and the slide's DOM marker */
  key: string;
  theme: ThemeName;
  /** plain text, announced on change: "Slide 7 of 22: {heading}" */
  heading: string;
}

export type Slide = Base &
  (
    | { kind: 'intro' }
    | { kind: 'connect' }
    | { kind: 'opening' }
    | { kind: 'calendar' }
    | { kind: 'beat'; act: StoryAct; beat: StoryBeat; firstOfAct: boolean; flings: boolean }
    | { kind: 'claude-intro'; hiddenCount: number }
    | { kind: 'sighting'; sighting: Sighting }
    | { kind: 'offenses-intro'; count: number }
    | { kind: 'offense'; item: ShameItem }
    | { kind: 'offense-rest'; items: ShameItem[] }
    | { kind: 'clean' }
    | { kind: 'score' }
    | { kind: 'persona' }
    | { kind: 'share' }
  );

export type SlideKind = Slide['kind'];

export interface DeckInput {
  github?: GitHubStats;
  testimony?: Testimony;
  hidden: ReadonlySet<SightingType>;
}

export const CLEAN_HEADING = 'Squeaky clean.';
export const OFFENSES_HEADING = 'Now for the roast.';
export const PERSONA_HEADING = 'Your GitHub personality is…';
/** How the page labels Persona.sentence (the share cards use the same words). */
export const RESOLUTION_LABEL = "New Year's resolution:";

export function buildSlides({ github, testimony, hidden }: DeckInput): Slide[] {
  const slides: Slide[] = [];
  let chapter = 0;
  const nextTheme = () => cycleTheme(chapter++);

  slides.push({
    key: 'intro',
    kind: 'intro',
    theme: 'ink',
    heading: github ? `GitHub Wrapped ${github.meta.period.label}` : 'GitHub Wrapped',
  });

  if (!github) {
    slides.push({ key: 'connect', kind: 'connect', theme: nextTheme(), heading: 'Connect GitHub to get your Wrapped.' });
    pushClaude(slides, testimony, hidden, nextTheme);
    return slides;
  }

  const { story, shame } = github;
  slides.push({ key: 'opening', kind: 'opening', theme: nextTheme(), heading: story.opening.headline });
  if (github.calendar.length > 0) {
    slides.push({ key: 'calendar', kind: 'calendar', theme: 'ink', heading: calendarHeading(github) });
  }

  const canFling = github.calendar.length > 0 && story.months.length > 0;
  let flingShown = false;
  for (const act of story.acts) {
    const full = act.beats.filter((b) => b.kind === 'full');
    if (full.length === 0) continue;
    const theme = nextTheme();
    full.forEach((beat, i) => {
      const flings = canFling && !flingShown && act.id === 'flings';
      if (flings) flingShown = true;
      slides.push({ key: `beat-${beat.id}`, kind: 'beat', theme, heading: beat.headline, act, beat, firstOfAct: i === 0, flings });
    });
  }

  pushClaude(slides, testimony, hidden, nextTheme);

  const items = shame.items;
  if (items.length === 0) {
    slides.push({ key: 'clean', kind: 'clean', theme: nextTheme(), heading: CLEAN_HEADING });
  } else {
    slides.push({ key: 'offenses-intro', kind: 'offenses-intro', theme: nextTheme(), heading: OFFENSES_HEADING, count: items.length });
    for (const item of items.slice(0, 3)) {
      slides.push({ key: `offense-${item.id}`, kind: 'offense', theme: nextTheme(), heading: `#${item.rank}: ${item.title}`, item });
    }
    const rest = items.slice(3);
    if (rest.length > 0) {
      slides.push({ key: 'offense-rest', kind: 'offense-rest', theme: nextTheme(), heading: 'And the rest', items: rest });
    }
  }

  slides.push({ key: 'score', kind: 'score', theme: nextTheme(), heading: `Shame score: ${shame.score}. ${shame.scoreLabel}` });
  slides.push({ key: 'persona', kind: 'persona', theme: nextTheme(), heading: `${PERSONA_HEADING} ${shame.persona.name}` });
  slides.push({ key: 'share', kind: 'share', theme: 'ink', heading: 'Share your Wrapped' });
  return slides;
}

/** The calendar slide's heading: "232 days with something to show." */
export function calendarHeading(github: GitHubStats): string {
  const active = github.calendar.filter((d) => d.count > 0).length;
  return `${active.toLocaleString('en-US')} ${active === 1 ? 'day' : 'days'} with something to show.`;
}

function pushClaude(
  slides: Slide[],
  testimony: Testimony | undefined,
  hidden: ReadonlySet<SightingType>,
  nextTheme: () => ThemeName,
): void {
  if (!testimony || testimony.sightings.length === 0) return;
  const theme = nextTheme();
  const shown = testimony.sightings.filter((s) => !hidden.has(s.type));
  const hiddenCount = testimony.sightings.length - shown.length;
  slides.push({ key: 'claude-intro', kind: 'claude-intro', theme, heading: 'Claude has notes.', hiddenCount });
  for (const s of shown) slides.push({ key: `sighting-${s.type}`, kind: 'sighting', theme, heading: s.title, sighting: s });
}

/** 1-based number of the first slide of a kind, or null. */
export function slideNumberOf(slides: Slide[], kind: SlideKind): number | null {
  const i = slides.findIndex((s) => s.kind === kind);
  return i < 0 ? null : i + 1;
}

/** DOM id of a slide's heading. */
export function headingIdFor(slide: Pick<Slide, 'key'>): string {
  return `slide-${slide.key}-heading`;
}

/**
 * Numbered calendar marks: one per full beat that marks days, in story order. Without a calendar
 * there is nothing to point at, so no beat gets a number.
 */
export function storyMarks(github: GitHubStats): { marks: SpineMark[]; byBeat: Map<string, number> } {
  const marks: SpineMark[] = [];
  const byBeat = new Map<string, number>();
  if (github.calendar.length === 0) return { marks, byBeat };
  for (const act of github.story.acts) {
    for (const beat of act.beats) {
      if (beat.kind === 'full' && beat.mark) {
        const n = marks.length + 1;
        marks.push({ n, from: beat.mark.from, to: beat.mark.to, label: beat.headline });
        byBeat.set(beat.id, n);
      }
    }
  }
  return { marks, byBeat };
}
