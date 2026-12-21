/** Renders one slide's content by kind. */

import type { GitHubShameId, GitHubStats, Testimony } from '../../api/types';
import { FIX_LOOP_THEME_ID } from '../../lib/fixLoop';
import { PRACTICES_THEME_ID, practicesFollowed } from '../../lib/practices';
import type { Slide } from '../../lib/slides';
import type { ShareSelection } from '../../share/types';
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
  onShareOffense(id: GitHubShameId): void;
  onSeeAll(): void;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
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
      return <EpisodesSlide github={github} headingId={headingId} />;
    case 'announcement':
      return <AnnouncementSlide post={slide.post} login={github.meta.login} headingId={headingId} />;
    case 'solo':
      return <SoloSlide item={slide.item} onShare={() => ctx.onShareOffense(slide.item.id)} headingId={headingId} />;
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
            onShare={() => ctx.onShareOffense(slide.hero.id)}
            headingId={headingId}
          />
        );
      }
      if (slide.def.id === FIX_LOOP_THEME_ID) {
        return <FixLoopSlide hero={slide.hero} onShare={() => ctx.onShareOffense(slide.hero.id)} headingId={headingId} />;
      }
      return (
        <ThemeSlide
          def={slide.def}
          hero={slide.hero}
          also={slide.also}
          onShare={() => ctx.onShareOffense(slide.hero.id)}
          headingId={headingId}
        />
      );
    case 'graveyard':
      return <GraveyardSlide stones={slide.stones} onShare={(item) => ctx.onShareOffense(item.id)} headingId={headingId} />;
    case 'clean':
      return <CleanSlide headingId={headingId} />;
    case 'reveal':
      return <RevealSlide github={github} headingId={headingId} />;
    case 'share':
      return (
        <ShareSlide
          github={github}
          testimony={testimony}
          selection={ctx.selection}
          onSelect={ctx.onSelect}
          onSeeAll={ctx.onSeeAll}
          headingId={headingId}
        />
      );
    default:
      return null;
  }
}
