/** Renders one slide's content by kind. */

import type { GitHubStats, Testimony } from '../../api/types';
import { FIX_LOOP_THEME_ID } from '../../lib/fixLoop';
import { PRACTICES_THEME_ID, practicesFollowed } from '../../lib/practices';
import type { Slide } from '../../lib/slides';
import type { Studio } from '../../share/studio';
import type { ShareChoice } from '../../share/types';
import { ClaudeSlide } from './slides/ClaudeSlides';
import { ShareSlide } from './slides/EndSlides';
import { FixLoopSlide } from './slides/FixLoopSlide';
import { GraveyardSlide } from './slides/GraveyardSlide';
import { MisspellingsSlide } from './slides/MisspellingsSlide';
import { PracticesSlide } from './slides/PracticesSlide';
import { RevealSlide } from './slides/RevealSlide';
import { CleanSlide, SoloBeatSlide, SoloSlide, ThemeSlide } from './slides/OffenseSlides';
import { AnnouncementSlide, ConnectSlide, EpisodesSlide, IntroSlide } from './slides/StorySlides';

export interface SlideContext {
  github?: GitHubStats;
  testimony?: Testimony;
  onNext(): void;
  onPrev(): void;
  /** "Brag about this": to the Share slide, with this slide picked there */
  onBrag(): void;
  /** what the Share slide needs; absent on the stage, which never shows it */
  share?: { studio: Studio; first: ShareChoice };
  /** on the stage, for a page of the slideshow: tall, and nothing on it can scroll */
  page?: boolean;
}

export function SlideContent({ slide, headingId, ctx }: { slide: Slide; headingId: string; ctx: SlideContext }) {
  const { github, testimony } = ctx;
  switch (slide.kind) {
    case 'intro':
      return <IntroSlide github={github} headingId={headingId} onStart={ctx.onNext} />;
    case 'connect':
      return <ConnectSlide headingId={headingId} hasClaude={!!testimony} hasNotes={!!testimony?.sightings.length} />;
    case 'sighting':
      return <ClaudeSlide sighting={slide.sighting} layout={slide.layout} headingId={headingId} />;
    case 'misspellings':
      return <MisspellingsSlide words={slide.words} headingId={headingId} />;
  }
  if (!github) return null;
  switch (slide.kind) {
    case 'episodes':
      return <EpisodesSlide github={github} headingId={headingId} page={ctx.page} />;
    case 'announcement':
      return <AnnouncementSlide post={slide.post} login={github.meta.login} headingId={headingId} />;
    case 'solo':
      return <SoloSlide item={slide.item} onShare={ctx.onBrag} headingId={headingId} />;
    case 'solo-beat':
      return <SoloBeatSlide beat={slide.beat} headingId={headingId} />;
    case 'offense-theme':
      if (slide.def.id === PRACTICES_THEME_ID) {
        const theme = new Set<string>(slide.def.offenses);
        return (
          <PracticesSlide
            year={github.meta.period.label}
            hero={slide.hero}
            practices={practicesFollowed(slide.hero, github.shame.items.filter((i) => theme.has(i.id)))}
            onShare={ctx.onBrag}
            headingId={headingId}
          />
        );
      }
      if (slide.def.id === FIX_LOOP_THEME_ID) {
        return <FixLoopSlide hero={slide.hero} onShare={ctx.onBrag} headingId={headingId} />;
      }
      return (
        <ThemeSlide
          def={slide.def}
          hero={slide.hero}
          also={slide.also}
          onShare={ctx.onBrag}
          headingId={headingId}
        />
      );
    case 'graveyard':
      return <GraveyardSlide stones={slide.stones} onShare={ctx.onBrag} headingId={headingId} />;
    case 'clean':
      return <CleanSlide headingId={headingId} />;
    // one element for both, so it stays mounted and the card itself turns
    case 'reveal':
    case 'badges':
      return (
        <RevealSlide
          side={slide.kind === 'badges' ? 'badges' : 'class'}
          github={github}
          testimony={testimony}
          onTurn={slide.kind === 'badges' ? ctx.onPrev : ctx.onNext}
          heading={slide.heading}
          headingId={headingId}
        />
      );
    case 'share':
      return ctx.share ? <ShareSlide {...ctx.share} headingId={headingId} /> : null;
    default:
      return null;
  }
}
