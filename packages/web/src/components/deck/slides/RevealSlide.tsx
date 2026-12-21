/**
 * The Reveal: the user's class, as a game card on a dark stage. Nothing else is on the slide
 * but the button that turns the card over to the badges.
 *
 * "After careful review, HR has classified you as…" comes first, alone; then the card is dealt face
 * down over it and flips. Under reduced motion only the finished card is there.
 */

import { useMemo, type CSSProperties } from 'react';
import type { GitHubStats, Testimony } from '../../../api/types';
import { badgesFor } from '../../../lib/badges';
import { COPY, revealHeading } from '../../../lib/copy';
import { classColour, rarityFor } from '../../../lib/gameCard';
import { ClassCard } from '../ClassCard';
import { SlideHeading } from '../parts';

export function RevealSlide({ github, testimony, headingId }: { github: GitHubStats; testimony?: Testimony; headingId: string }) {
  const { persona, score, scoreLabel } = github.shame;
  const badges = useMemo(() => badgesFor(github, testimony), [github, testimony]);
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
      <ClassCard persona={persona} score={score} scoreLabel={scoreLabel} badges={badges} />
    </>
  );
}
