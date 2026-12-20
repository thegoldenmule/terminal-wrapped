/**
 * The finale: shame score, GitHub personality, and the share slide.
 */

import type { GitHubStats, SightingType, Testimony } from '../../../api/types';
import { wrongTallyLine } from '../../../lib/charges';
import { PERSONA_HEADING, RESOLUTION_LABEL } from '../../../lib/slides';
import { ShareSection } from '../../../share/ShareSection';
import type { ShareSelection } from '../../../share/types';
import { ShameMeter } from '../../score/ShameMeter';
import { RichText } from '../../text/RichText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { LEAD, PRIMARY } from '../styles';

export function ScoreSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { shame } = github;
  const tally = shame.items.length === 0 || shame.persona.id === 'clean' ? null : wrongTallyLine(shame.wrongTally);
  return (
    <div className="text-center">
      <Reveal>
        <SlideHeading id={headingId}>
          <Eyebrow as="span">Your shame score</Eyebrow>
        </SlideHeading>
      </Reveal>
      <Reveal pop className="mt-8">
        <ShameMeter score={shame.score} label={shame.scoreLabel} size="lg" />
      </Reveal>
      {tally && (
        <Reveal>
          <RichText as="p" text={tally} className={`mx-auto mt-8 max-w-xl ${LEAD}`} />
        </Reveal>
      )}
    </div>
  );
}

export function PersonaSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { persona, callbacks } = github.shame;
  const clean = persona.id === 'clean';
  return (
    <div className="min-w-0">
      <SlideHeading id={headingId}>
        <Reveal as="span" className="block text-2xl font-black sm:text-3xl">
          {PERSONA_HEADING}
        </Reveal>
        <Reveal as="span" pop className="mt-4 block font-black leading-[0.92] tracking-tighter text-[clamp(3rem,min(13vw,14vh),8rem)]">
          {persona.name}
        </Reveal>
      </SlideHeading>
      <Reveal as="p" className={`mt-5 ${LEAD}`}>
        {persona.line}
      </Reveal>
      {persona.sideOf && !clean && (
        <Reveal as="p" className="mt-3 text-lg font-semibold text-muted">
          with a side of <span className="font-black text-fg">{persona.sideOf}</span>
        </Reveal>
      )}
      <Reveal className="mt-8 rounded-2xl bg-panel p-5">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-muted">{RESOLUTION_LABEL}</p>
        <p className="mt-1 text-xl font-black sm:text-2xl">{persona.sentence}</p>
      </Reveal>
      {callbacks.length > 0 && (
        <Reveal className="mt-6 space-y-1">
          {callbacks.map((line, i) => (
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
          <Eyebrow as="span">That's a wrap</Eyebrow>
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-2">
        <div data-no-advance>
          <ShareSection
            github={github}
            testimony={testimony}
            hiddenSightings={hiddenSightings}
            selection={selection}
            onSelect={onSelect}
          />
        </div>
      </Reveal>
      <Reveal className="flex flex-wrap items-center gap-4">
        <button type="button" onClick={onSeeAll} className={PRIMARY}>
          See everything <span aria-hidden="true">→</span>
        </button>
        <span className="text-sm font-semibold text-muted">Every offense, every receipt, on one page.</span>
      </Reveal>
    </div>
  );
}
