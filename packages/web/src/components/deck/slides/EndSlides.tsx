/**
 * The finale's last slide: Share. Any slide as an image, large; the thumbnails to pick another; the
 * buttons and the link to See everything. (The Reveal is in RevealSlide.tsx.)
 */

import { COPY } from '../../../lib/copy';
import { ShareSection } from '../../../share/ShareSection';
import type { Studio } from '../../../share/studio';
import type { ShareChoice } from '../../../share/types';
import { Reveal, SeeAllLink, SlideHeading } from '../parts';

export function ShareSlide({ studio, first, headingId }: { studio: Studio; first: ShareChoice; headingId: string }) {
  return (
    // the picture gets most of the slide's own padding: only the header and the back button need it
    <div className="min-w-0 sm:-mb-16 sm:-mt-5">
      <SlideHeading id={headingId} className="sr-only">
        {COPY.shareHeading}
      </SlideHeading>
      <Reveal>
        <ShareSection studio={studio} first={first} around="19rem" />
      </Reveal>
      <Reveal className="mt-1 text-center">
        <SeeAllLink />
      </Reveal>
    </div>
  );
}
