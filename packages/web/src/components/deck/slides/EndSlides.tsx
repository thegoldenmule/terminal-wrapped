/**
 * The finale's last slide: Share. The card is the slide; under it two buttons and the link to See
 * everything. (The Reveal is in RevealSlide.tsx.)
 */

import type { GitHubStats } from '../../../api/types';
import { COPY } from '../../../lib/copy';
import { ShareSection } from '../../../share/ShareSection';
import type { ShareSelection } from '../../../share/types';
import { Reveal, SeeAllLink, SlideHeading } from '../parts';

export function ShareSlide({ github, selection, headingId }: { github: GitHubStats; selection: ShareSelection; headingId: string }) {
  return (
    <div className="min-w-0">
      <SlideHeading id={headingId} className="sr-only">
        {COPY.shareHeading}
      </SlideHeading>
      <Reveal>
        <ShareSection github={github} selection={selection} />
      </Reveal>
      <Reveal className="mt-2 text-center">
        <SeeAllLink />
      </Reveal>
    </div>
  );
}
