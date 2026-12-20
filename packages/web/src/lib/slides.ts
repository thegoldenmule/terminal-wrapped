/**
 * The deck: which slides exist, in which order, with which colour. Pure; type imports only
 * (runs under node --test).
 *
 * Order (a slide appears only when its data exists):
 *   cold open → Episodes → The Day → The Announcement → Top Artists → The Byline →
 *   up to 3 Claude slides (one may be said-vs-did) → themed offense slides (or Suspiciously Clean)
 *   → The Reveal → Share.
 * Without GitHub: cold open → "Nothing to make fun of yet" → Claude slides.
 *
 * Every slide takes the next colour of the cycle (the Claude slides share one); the cold open and
 * share are always ink.
 */

import type { GitHubShameId, GitHubStats, ShameItem, Sighting, SightingType, StoryBeat, Testimony } from '../api/types';
import { announcement, plainText, type Announcement } from './announcement.ts';
import { artistsHeading, topArtists, type ArtistRow } from './artists.ts';
import type { SpineMark } from './calendar.ts';
import { COPY } from './copy.ts';
import { cycleTheme, type ThemeName } from './palette.ts';
import { BYLINE_ID, fullBeats, themeGroups, UNSHOWN_BEATS, type AlsoLine, type OffenseThemeDef } from './themes.ts';

interface Base {
  /** stable across renders; the React key and the slide's DOM marker */
  key: string;
  theme: ThemeName;
  /** plain text, announced on change: "Slide 7 of 14: {heading}" */
  heading: string;
}

/** What every Claude slide carries: the first one has the eyebrow and "bring them back". */
export interface ClaudeSlideBase {
  sighting: Sighting;
  first: boolean;
  hiddenCount: number;
  /** shown sightings past the third, as a strip on the last Claude slide */
  extras: Sighting[];
}

export type Slide = Base &
  (
    | { kind: 'intro' }
    | { kind: 'connect' }
    | { kind: 'episodes' }
    | { kind: 'day'; beat: StoryBeat }
    | { kind: 'announcement'; post: Announcement }
    | { kind: 'artists'; rows: ArtistRow[] }
    | { kind: 'byline'; item: ShameItem }
    | ({ kind: 'sighting' } & ClaudeSlideBase)
    | ({ kind: 'said-did'; item: ShameItem } & ClaudeSlideBase)
    | { kind: 'claude-hidden'; hiddenCount: number }
    | { kind: 'offense-theme'; def: OffenseThemeDef; hero: ShameItem; also: AlsoLine[] }
    | { kind: 'clean' }
    | { kind: 'reveal' }
    | { kind: 'share' }
  );

export type SlideKind = Slide['kind'];

export interface DeckInput {
  github?: GitHubStats;
  testimony?: Testimony;
  hidden: ReadonlySet<SightingType>;
}

/** At most this many Claude slides; more shown sightings fold into a strip on the last one. */
export const CLAUDE_SLIDES_MAX = 3;

/** Said vs did: a sighting type and the offense it contradicts. */
export const SAID_DID: Partial<Record<SightingType, GitHubShameId>> = {
  'minimum-viable-management': 'cowboy-merge',
  'restraining-order': 'force-pushes',
  'territorial-display': 'force-pushes',
  'trained-human': 'fix-spiral',
  'full-surrender': 'ai-coauthor',
  grunt: 'commit-crimes',
};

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
    slides.push({ key: 'connect', kind: 'connect', theme: nextTheme(), heading: COPY.noGitHubTitle });
    pushClaude(slides, testimony, hidden, new Map(), nextTheme);
    return slides;
  }

  const { story, shame } = github;
  const beats = fullBeats(github);
  const items = new Map(shame.items.map((i) => [i.id, i]));

  slides.push({ key: 'episodes', kind: 'episodes', theme: nextTheme(), heading: story.opening.headline });

  const peak = beats.get('peak-vs-month');
  if (peak) slides.push({ key: 'day', kind: 'day', theme: nextTheme(), heading: peak.headline, beat: peak });

  const post = announcement(github);
  if (post) slides.push({ key: 'announcement', kind: 'announcement', theme: nextTheme(), heading: plainText(post.text), post });

  const artists = topArtists(story.months);
  if (artists) {
    slides.push({ key: 'artists', kind: 'artists', theme: nextTheme(), heading: artistsHeading(artists.distinct), rows: artists.rows });
  }

  const byline = items.get(BYLINE_ID);
  if (byline) slides.push({ key: 'byline', kind: 'byline', theme: nextTheme(), heading: byline.shareLine, item: byline });

  pushClaude(slides, testimony, hidden, items, nextTheme);

  const groups = themeGroups(github);
  for (const g of groups) {
    slides.push({
      key: `theme-${g.def.id}`,
      kind: 'offense-theme',
      theme: nextTheme(),
      heading: g.hero.shareLine,
      def: g.def,
      hero: g.hero,
      also: g.also,
    });
  }
  if (groups.length === 0 && !byline) {
    slides.push({ key: 'clean', kind: 'clean', theme: nextTheme(), heading: `${COPY.cleanTitle} ${COPY.cleanKicker}` });
  }

  slides.push({ key: 'reveal', kind: 'reveal', theme: nextTheme(), heading: `${COPY.revealEyebrow} ${shame.persona.name}` });
  slides.push({ key: 'share', kind: 'share', theme: 'ink', heading: COPY.shareEyebrow });
  return slides;
}

/**
 * The Claude slides. At most one is said-vs-did: the first shown sighting with a quote whose paired
 * offense exists. If it would fall past the third slide, it takes the third slide's place.
 * With every sighting hidden, one slide says so and offers them back.
 */
function pushClaude(
  slides: Slide[],
  testimony: Testimony | undefined,
  hidden: ReadonlySet<SightingType>,
  items: Map<GitHubShameId, ShameItem>,
  nextTheme: () => ThemeName,
): void {
  if (!testimony || testimony.sightings.length === 0) return;
  const theme = nextTheme();
  const shown = testimony.sightings.filter((s) => !hidden.has(s.type));
  const hiddenCount = testimony.sightings.length - shown.length;
  if (shown.length === 0) {
    slides.push({ key: 'claude-hidden', kind: 'claude-hidden', theme, heading: COPY.allHiddenTitle, hiddenCount });
    return;
  }
  const pairOf = (s: Sighting) => {
    const id = SAID_DID[s.type];
    return s.quote && id ? items.get(id) : undefined;
  };
  const pair = shown.find((s) => pairOf(s));
  let primary = shown.slice(0, CLAUDE_SLIDES_MAX);
  if (pair && !primary.includes(pair)) primary = [...shown.slice(0, CLAUDE_SLIDES_MAX - 1), pair];
  const extras = shown.filter((s) => !primary.includes(s));
  primary.forEach((sighting, i) => {
    const base: ClaudeSlideBase = {
      sighting,
      first: i === 0,
      hiddenCount: i === 0 ? hiddenCount : 0,
      extras: i === primary.length - 1 ? extras : [],
    };
    const item = sighting === pair ? pairOf(sighting) : undefined;
    const key = `sighting-${sighting.type}`;
    if (item) slides.push({ key, kind: 'said-did', theme, heading: sighting.title, item, ...base });
    else slides.push({ key, kind: 'sighting', theme, heading: sighting.title, ...base });
  });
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
