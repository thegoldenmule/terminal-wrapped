/**
 * The Reveal: the user's class, as a game card on a dark stage. Nothing else is on the slide.
 *
 * "After careful review, HR has classified you as…" comes first, alone; then the card is dealt face
 * down over it and flips. Under reduced motion only the finished card is there.
 */

import type { CSSProperties } from 'react';
import type { GitHubStats } from '../../../api/types';
import { COPY, revealHeading } from '../../../lib/copy';
import { classColour, rarityFor } from '../../../lib/gameCard';
import { ClassCard } from '../ClassCard';
import { SlideHeading } from '../parts';

export function RevealSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { persona, score, scoreLabel } = github.shame;
  return (
    <>
      <div
        className="class-stage"
        data-rarity={rarityFor(score)}
        style={{ '--hue': classColour(persona.id) } as CSSProperties}
        aria-hidden="true"
      >
        <div className="class-rays" />
      </div>
      <SlideHeading id={headingId} className="sr-only">
        {revealHeading(persona.name)}
      </SlideHeading>
      <p className="class-setup text-balance text-center text-xl font-semibold sm:text-3xl" aria-hidden="true">
        {COPY.revealEyebrow}
      </p>
      <ClassCard persona={persona} score={score} scoreLabel={scoreLabel} />
    </>
  );
}
