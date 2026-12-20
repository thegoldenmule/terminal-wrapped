/**
 * The finale: The Reveal (persona, score badge, resolution, 1–2 callbacks) and Share.
 */

import type { GitHubStats, SightingType, Testimony } from '../../../api/types';
import { COPY, revealCallbacks, scoreBadge, scoreKicker } from '../../../lib/copy';
import { ShareSection } from '../../../share/ShareSection';
import type { ShareSelection } from '../../../share/types';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { PRIMARY } from '../styles';

export function RevealSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { persona, callbacks, score, scoreLabel } = github.shame;
  const clean = persona.id === 'clean';
  const lines = revealCallbacks(callbacks);
  return (
    <div className="min-w-0">
      <SlideHeading id={headingId}>
        <Reveal as="span" className="block text-lg font-black sm:text-2xl">
          {COPY.revealEyebrow}
        </Reveal>
        <Reveal as="span" pop className="mt-3 block font-black leading-[0.92] tracking-tighter text-[clamp(2.8rem,min(12vw,12vh),7.5rem)]">
          {persona.name}
        </Reveal>
      </SlideHeading>
      {persona.sideOf && !clean && (
        <Reveal as="p" className="mt-2 text-lg font-semibold text-muted sm:text-xl">
          {COPY.sideOf} <span className="font-black text-fg">{persona.sideOf}</span>
        </Reveal>
      )}
      <Reveal as="p" className="mt-4 text-xl font-semibold leading-snug sm:text-2xl">
        {persona.line}
      </Reveal>
      <Reveal className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="inline-block rounded-full bg-fg px-4 py-1.5 text-lg font-black tabular-nums text-bg sm:text-xl">
          {scoreBadge(score, scoreLabel)}
        </span>
        <span className="text-base font-bold sm:text-lg">{scoreKicker(score)}</span>
      </Reveal>
      <Reveal className="mt-5 rounded-2xl bg-panel p-4 sm:p-5">
        <p className="text-lg font-black leading-snug sm:text-xl">
          <span className="text-muted">{COPY.resolution}</span> {persona.sentence}
        </p>
      </Reveal>
      {lines.length > 0 && (
        <Reveal className="mt-4 space-y-1">
          {lines.map((line, i) => (
            <p key={i} className="text-base font-semibold text-muted">
              {line}
            </p>
          ))}
        </Reveal>
      )}
    </div>
  );
}

export interface ShareSlideProps {
  github: GitHubStats;
  testimony?: Testimony;
  hiddenSightings: ReadonlySet<SightingType>;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
  onSeeAll(): void;
  headingId: string;
}

export function ShareSlide({ github, testimony, hiddenSightings, selection, onSelect, onSeeAll, headingId }: ShareSlideProps) {
  return (
    <div className="min-w-0">
      <Reveal>
        <SlideHeading id={headingId}>
          <Eyebrow as="span">{COPY.shareEyebrow}</Eyebrow>
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-2">
        <div data-no-advance>
          <ShareSection github={github} testimony={testimony} hiddenSightings={hiddenSightings} selection={selection} onSelect={onSelect} />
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
