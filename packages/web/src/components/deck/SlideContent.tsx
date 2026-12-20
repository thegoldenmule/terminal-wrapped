/** Renders one slide's content by kind. */

import type { GitHubShameId, GitHubStats, SightingType, Testimony } from '../../api/types';
import type { Slide } from '../../lib/slides';
import type { ShareSelection } from '../../share/types';
import { ClaudeHiddenSlide, SaidDidSlide, SightingSlide } from './slides/ClaudeSlides';
import { RevealSlide, ShareSlide } from './slides/EndSlides';
import { BylineSlide, CleanSlide, SoloBeatSlide, SoloSlide, ThemeSlide } from './slides/OffenseSlides';
import { AnnouncementSlide, ConnectSlide, EpisodesSlide, IntroSlide } from './slides/StorySlides';

export interface SlideContext {
  github?: GitHubStats;
  testimony?: Testimony;
  hiddenSightings: ReadonlySet<SightingType>;
  onHide(type: SightingType): void;
  onShowHidden(): void;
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
      return <ConnectSlide headingId={headingId} hasClaude={!!testimony} />;
    case 'claude-hidden':
      return <ClaudeHiddenSlide hiddenCount={slide.hiddenCount} onShowHidden={ctx.onShowHidden} headingId={headingId} />;
    case 'sighting':
    case 'said-did': {
      if (!testimony) return null;
      const common = {
        sighting: slide.sighting,
        first: slide.first,
        hiddenCount: slide.hiddenCount,
        extras: slide.extras,
        testimony,
        onHide: ctx.onHide,
        onShowHidden: ctx.onShowHidden,
        headingId,
      };
      return slide.kind === 'said-did' ? <SaidDidSlide {...common} item={slide.item} /> : <SightingSlide {...common} />;
    }
  }
  if (!github) return null;
  switch (slide.kind) {
    case 'episodes':
      return <EpisodesSlide github={github} headingId={headingId} />;
    case 'announcement':
      return <AnnouncementSlide post={slide.post} login={github.meta.login} headingId={headingId} />;
    case 'byline':
      return <BylineSlide item={slide.item} login={github.meta.login} onShare={() => ctx.onShareOffense(slide.item.id)} headingId={headingId} />;
    case 'solo':
      return <SoloSlide item={slide.item} onShare={() => ctx.onShareOffense(slide.item.id)} headingId={headingId} />;
    case 'solo-beat':
      return <SoloBeatSlide beat={slide.beat} headingId={headingId} />;
    case 'offense-theme':
      return (
        <ThemeSlide
          def={slide.def}
          hero={slide.hero}
          also={slide.also}
          onShare={() => ctx.onShareOffense(slide.hero.id)}
          headingId={headingId}
        />
      );
    case 'clean':
      return <CleanSlide headingId={headingId} />;
    case 'reveal':
      return <RevealSlide github={github} headingId={headingId} />;
    case 'share':
      return (
        <ShareSlide
          github={github}
          testimony={testimony}
          hiddenSightings={ctx.hiddenSightings}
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
