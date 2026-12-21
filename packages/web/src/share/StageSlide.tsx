/** One slide on the stage (stage.ts): the slide as in the deck, and the line at its foot. */

import type { GitHubStats, Testimony } from '../api/types';
import { SlideContent } from '../components/deck/SlideContent';
import { SlideFrame } from '../components/deck/SlideFrame';
import { headingIdFor, isWide, type Slide } from '../lib/slides';

export interface StageJob {
  slide: Slide;
  /** its place in the deck, 0-based: it picks the shape behind the slide */
  index: number;
  github: GitHubStats;
  testimony?: Testimony;
  /** "GitHub Wrapped 2026 · @octocat" */
  foot: string;
  /** a page of the slideshow, not an image */
  page?: boolean;
}

const noop = () => {};

export function StageSlide({ slide, index, github, testimony, foot, page }: StageJob) {
  const headingId = headingIdFor(slide);
  return (
    <SlideFrame slideKey={slide.key} theme={slide.theme} headingId={headingId} index={index} dir={1} wide={isWide(slide)}>
      <SlideContent slide={slide} headingId={headingId} ctx={{ github, testimony, onNext: noop, onPrev: noop, onBrag: noop, page }} />
      {/* the cold open says it already, larger */}
      {slide.kind !== 'intro' && <p className="stage-foot">{foot}</p>}
    </SlideFrame>
  );
}
