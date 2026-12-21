/**
 * The Reveal: the user's class, as a game card on a dark stage, and the slide after it: the same card
 * turned over to the badges. Two slides, one component that stays mounted (`Slide.frame`), so between
 * them only the card moves. Nothing else is there but the button that turns it.
 *
 * "After careful review, HR has classified you as…" comes first, alone; then the card is dealt face
 * down over it and flips. That entrance plays whenever the class side is arrived at from another
 * slide, and never on the badge side; going on while it plays cuts it short. Under reduced motion only
 * the finished card is there.
 */

import { useIsPresent, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GitHubStats, Testimony } from '../../../api/types';
import { badgesFor } from '../../../lib/badges';
import { COPY } from '../../../lib/copy';
import { classColour, rarityFor } from '../../../lib/gameCard';
import { ClassCard, type CardSide } from '../ClassCard';
import { SlideHeading } from '../parts';

export interface RevealSlideProps {
  side: CardSide;
  github: GitHubStats;
  testimony?: Testimony;
  /** to the other side, which is the next or the previous slide */
  onTurn(): void;
  heading: string;
  headingId: string;
}

export function RevealSlide({ heading, headingId, ...card }: RevealSlideProps) {
  // Coming straight back can find this slide still leaving. That is a new visit too.
  const present = useIsPresent();
  const [visit, setVisit] = useState({ present, n: 0 });
  if (visit.present !== present) setVisit({ present, n: present ? visit.n + 1 : visit.n });
  return (
    <>
      <SlideHeading id={headingId} className="sr-only">
        {heading}
      </SlideHeading>
      <Stage key={visit.n} {...card} />
    </>
  );
}

function Stage({ side, github, testimony, onTurn }: Omit<RevealSlideProps, 'heading' | 'headingId'>) {
  const { persona, score, scoreLabel } = github.shame;
  const badges = useMemo(() => badgesFor(github, testimony), [github, testimony]);
  const reduce = useReducedMotion();
  const card = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(side === 'badges');
  /** the entrance is over, or there was none */
  const landed = done || !!reduce;
  /** no entrance from here on: turned to the badges, whatever was still playing is dropped */
  const dealt = landed || side === 'badges';

  // Cut short, the card first lies face up in its place, and turns only once the browser has seen it there.
  useEffect(() => {
    if (landed || !dealt) return;
    requestAnimationFrame(() => {
      card.current?.getBoundingClientRect();
      setDone(true);
    });
  }, [landed, dealt]);

  return (
    <>
      <div
        className="class-stage"
        data-rarity={rarityFor(score)}
        data-dealt={dealt || undefined}
        style={{ '--hue': classColour(persona.id) } as CSSProperties}
        aria-hidden="true"
      >
        <div className="class-rays" />
      </div>
      {!dealt && (
        <p className="class-setup text-balance text-center text-xl font-semibold sm:text-3xl" aria-hidden="true">
          {COPY.revealEyebrow}
        </p>
      )}
      <ClassCard
        ref={card}
        persona={persona}
        score={score}
        scoreLabel={scoreLabel}
        badges={badges}
        side={side}
        dealt={dealt}
        landed={landed}
        onLanded={() => setDone(true)}
        onTurn={onTurn}
      />
    </>
  );
}
