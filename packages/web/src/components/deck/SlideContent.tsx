/** Renders one slide's content by kind. */

import type { GitHubShameId, GitHubStats, SightingType, Testimony } from '../../api/types';
import type { SpineMark } from '../../lib/calendar';
import type { Slide } from '../../lib/slides';
import type { ShareSelection } from '../../share/types';
import { ClaudeIntroSlide, SightingSlide } from './slides/ClaudeSlides';
import { PersonaSlide, ScoreSlide, ShareSlide } from './slides/EndSlides';
import { CleanSlide, OffenseRestSlide, OffenseSlide, OffensesIntroSlide } from './slides/OffenseSlides';
import { BeatSlide, CalendarSlide, ConnectSlide, IntroSlide, OpeningSlide } from './slides/StorySlides';

export interface SlideContext {
  github?: GitHubStats;
  testimony?: Testimony;
  marks: SpineMark[];
  markByBeat: Map<string, number>;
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
    case 'claude-intro':
      return testimony ? (
        <ClaudeIntroSlide testimony={testimony} hiddenCount={slide.hiddenCount} onShowHidden={ctx.onShowHidden} headingId={headingId} />
      ) : null;
    case 'sighting':
      return <SightingSlide sighting={slide.sighting} onHide={() => ctx.onHide(slide.sighting.type)} headingId={headingId} />;
  }
  if (!github) return null;
  switch (slide.kind) {
    case 'opening':
      return <OpeningSlide github={github} headingId={headingId} />;
    case 'calendar':
      return <CalendarSlide github={github} marks={ctx.marks} headingId={headingId} />;
    case 'beat':
      return (
        <BeatSlide
          github={github}
          act={slide.act}
          beat={slide.beat}
          firstOfAct={slide.firstOfAct}
          flings={slide.flings}
          mark={ctx.markByBeat.get(slide.beat.id)}
          headingId={headingId}
        />
      );
    case 'offenses-intro':
      return <OffensesIntroSlide count={slide.count} headingId={headingId} />;
    case 'offense':
      return <OffenseSlide item={slide.item} onShare={() => ctx.onShareOffense(slide.item.id)} headingId={headingId} />;
    case 'offense-rest':
      return <OffenseRestSlide items={slide.items} headingId={headingId} />;
    case 'clean':
      return <CleanSlide headingId={headingId} />;
    case 'score':
      return <ScoreSlide github={github} headingId={headingId} />;
    case 'persona':
      return <PersonaSlide github={github} headingId={headingId} />;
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
