/**
 * The finale's last slide: Share. (The Reveal is in RevealSlide.tsx.)
 */

import type { GitHubStats, Testimony } from '../../../api/types';
import { COPY } from '../../../lib/copy';
import { ShareSection } from '../../../share/ShareSection';
import type { ShareSelection } from '../../../share/types';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { PRIMARY } from '../styles';

export interface ShareSlideProps {
  github: GitHubStats;
  testimony?: Testimony;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
  onSeeAll(): void;
  headingId: string;
}

export function ShareSlide({ github, testimony, selection, onSelect, onSeeAll, headingId }: ShareSlideProps) {
  return (
    <div className="min-w-0">
      <Reveal>
        <SlideHeading id={headingId}>
          <Eyebrow as="span">{COPY.shareEyebrow}</Eyebrow>
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-2">
        <div data-no-advance>
          <ShareSection github={github} testimony={testimony} selection={selection} onSelect={onSelect} />
        </div>
      </Reveal>
      <Reveal className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={onSeeAll} className={PRIMARY}>
          {COPY.seeAll} <span aria-hidden="true">→</span>
        </button>
      </Reveal>
    </div>
  );
}
