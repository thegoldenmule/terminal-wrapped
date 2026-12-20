/**
 * The opening chapters: intro, "connect GitHub", the opening number, the calendar and one slide
 * per story beat.
 */

import type { GitHubStats, StoryAct, StoryBeat } from '../../../api/types';
import type { SpineMark } from '../../../lib/calendar';
import { splitHeadline } from '../../../lib/charges';
import { formatNumber, pluralize } from '../../../lib/format';
import { formatDateSpan, formatShortSpan } from '../../../lib/period';
import { Footnote } from '../../evidence/Footnote';
import { ReceiptItem } from '../../evidence/ReceiptItem';
import { CountUp, CountUpText } from '../../motion/CountUp';
import { CalendarSpine } from '../../story/CalendarSpine';
import { FlingStrip } from '../../story/FlingStrip';
import { RichText } from '../../text/RichText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { calendarHeading } from '../../../lib/slides';
import { DISPLAY, HUGE, LEAD, PRIMARY, TITLE } from '../styles';

/** A headline that starts with a number gets the giant count-up; anything else is display type. */
function BigHeadline({ id, text, star = false }: { id: string; text: string; star?: boolean }) {
  const { lead, rest } = splitHeadline(text);
  const mark = star ? (
    <span aria-hidden="true" className="align-top text-[0.4em] text-muted">
      *
    </span>
  ) : null;
  if (!lead) {
    return (
      <Reveal>
        <SlideHeading id={id} className={`mt-6 ${DISPLAY}`}>
          {text}
          {mark}
        </SlideHeading>
      </Reveal>
    );
  }
  return (
    <SlideHeading id={id} className="mt-6">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        <Reveal as="span" pop className={`block tabular-nums ${HUGE}`}>
          <CountUpText text={lead} />
          {mark}
        </Reveal>
        {rest && (
          <Reveal as="span" className={`mt-3 block ${TITLE}`}>
            {rest}
          </Reveal>
        )}
      </span>
    </SlideHeading>
  );
}

export function IntroSlide({ github, headingId, onStart }: { github?: GitHubStats; headingId: string; onStart(): void }) {
  const label = github?.meta.period.label;
  const other = github && !github.meta.isViewer;
  return (
    <div>
      <Reveal>
        <Eyebrow>GitHub Wrapped</Eyebrow>
      </Reveal>
      <SlideHeading id={headingId} className="mt-6">
        <span className="sr-only">GitHub Wrapped {label ?? ''}</span>
        <Reveal as="span" pop className="block font-black leading-[0.85] tracking-tighter tabular-nums text-accent text-[clamp(5.5rem,30vw,16rem)]">
          <span aria-hidden="true">{label ?? 'Wrapped'}</span>
        </Reveal>
      </SlideHeading>
      {github && (
        <>
          <Reveal as="p" className="mt-6 break-all text-3xl font-black sm:text-4xl">
            @{github.meta.login}
          </Reveal>
          <Reveal as="p" className="mt-2 text-lg font-semibold text-muted">
            {formatDateSpan(github.meta.period.from, github.meta.period.to)}
          </Reveal>
        </>
      )}
      {other && (
        <Reveal as="p" className="mt-4 max-w-md text-base text-muted">
          @{github.meta.login} is another account, not the one signed in to gh.
        </Reveal>
      )}
      <Reveal className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={onStart} className={PRIMARY}>
          Tap to start <span aria-hidden="true">→</span>
        </button>
        <span className="text-sm font-semibold text-muted">or press → · Space</span>
      </Reveal>
    </div>
  );
}

export function ConnectSlide({ headingId, hasClaude }: { headingId: string; hasClaude: boolean }) {
  return (
    <div>
      <Reveal>
        <Eyebrow>One thing first</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className={`mt-6 ${DISPLAY}`}>
          Connect GitHub to get your Wrapped.
        </SlideHeading>
      </Reveal>
      <Reveal as="p" className={`mt-6 ${LEAD}`}>
        Install <span className="font-mono font-black">gh</span>, sign in, then run this again:
      </Reveal>
      <Reveal>
        <pre data-no-advance className="mt-5 w-fit max-w-full select-text overflow-x-auto rounded-2xl bg-panel px-5 py-4 font-mono text-xl font-bold">
          gh auth login
        </pre>
      </Reveal>
      {hasClaude && (
        <Reveal as="p" className="mt-8 text-lg font-semibold text-muted">
          Meanwhile, Claude has notes. Keep tapping.
        </Reveal>
      )}
    </div>
  );
}

export function OpeningSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { opening } = github.story;
  const { totals, meta } = github;
  const chips = [
    totals.commits != null && totals.commits > 0 ? { n: totals.commits, label: pluralize(totals.commits, 'commit') } : null,
    totals.prsMerged != null && totals.prsMerged > 0 ? { n: totals.prsMerged, label: `${pluralize(totals.prsMerged, 'PR')} merged` } : null,
    totals.reviewsGiven != null && totals.reviewsGiven > 0 ? { n: totals.reviewsGiven, label: pluralize(totals.reviewsGiven, 'review') } : null,
  ].filter((c): c is { n: number; label: string } => c !== null);
  return (
    <div>
      <Reveal>
        <Eyebrow>{meta.period.kind === 'year' ? `Your ${meta.period.label}` : `${meta.period.label}, wrapped`}</Eyebrow>
      </Reveal>
      <BigHeadline id={headingId} text={opening.headline} star={opening.basis === 'sample'} />
      {opening.body && (
        <Reveal>
          <RichText as="p" text={opening.body} className={`mt-6 ${LEAD}`} />
        </Reveal>
      )}
      {chips.length > 0 && (
        <Reveal className="mt-10">
          <dl className="grid grid-cols-3 gap-3">
            {chips.map((c) => (
              <div key={c.label} className="min-w-0 rounded-2xl bg-panel px-3 py-3 sm:px-4">
                <dt className="sr-only">{c.label}</dt>
                <dd>
                  <CountUp value={c.n} className="block text-2xl font-black tabular-nums sm:text-4xl" />
                  <span className="mt-1 block break-words text-[10px] font-bold uppercase tracking-[0.04em] text-muted sm:text-sm sm:tracking-[0.12em]">{c.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      )}
      {opening.basis === 'sample' && (
        <Reveal>
          <Footnote text="From what GitHub let us read." marker className="mt-4" />
        </Reveal>
      )}
    </div>
  );
}

export function CalendarSlide({ github, marks, headingId }: { github: GitHubStats; marks: SpineMark[]; headingId: string }) {
  const days = github.calendar;
  const total = days.reduce((a, d) => a + d.count, 0);
  return (
    <div className="min-w-0">
      <Reveal>
        <Eyebrow>Day by day</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className={`mt-6 ${TITLE}`}>
          {calendarHeading(github)}
        </SlideHeading>
      </Reveal>
      <Reveal as="p" className="mt-3 text-lg font-semibold text-muted">
        {formatNumber(total)} {pluralize(total, 'contribution')}. The numbered marks come up next.
      </Reveal>
      <Reveal className="mt-8 min-w-0">
        <CalendarSpine calendar={days} marks={marks} period={github.meta.period} />
      </Reveal>
    </div>
  );
}

export interface BeatSlideProps {
  github: GitHubStats;
  act: StoryAct;
  beat: StoryBeat;
  firstOfAct: boolean;
  flings: boolean;
  /** calendar mark number, when the beat marks days */
  mark?: number;
  headingId: string;
}

export function BeatSlide({ github, act, beat, firstOfAct, flings, mark, headingId }: BeatSlideProps) {
  const sampled = beat.basis === 'sample' && !!beat.footnote;
  return (
    <div className="min-w-0">
      <Reveal className="flex flex-wrap items-center gap-3">
        <Eyebrow>{act.title}</Eyebrow>
        {beat.mark && (
          <span className="inline-flex items-center gap-2 rounded-full border-2 border-fg px-3 py-0.5 text-sm font-bold">
            {mark !== undefined && <span className="tabular-nums">{mark} ·</span>}
            {formatShortSpan(beat.mark.from, beat.mark.to)}
          </span>
        )}
      </Reveal>
      {firstOfAct && act.intro && (
        <Reveal as="p" className="mt-5 text-lg font-semibold text-muted">
          {act.intro}
        </Reveal>
      )}
      <BigHeadline id={headingId} text={beat.headline} star={sampled} />
      {beat.body && (
        <Reveal>
          <RichText as="p" text={beat.body} className={`mt-6 ${LEAD}`} />
        </Reveal>
      )}
      {flings && (
        <Reveal className="mt-8">
          <FlingStrip months={github.story.months} />
        </Reveal>
      )}
      {beat.receipts.length > 0 && (
        <Reveal className="mt-8 space-y-3 rounded-2xl bg-panel p-4 sm:p-5">
          {beat.receipts.slice(0, 3).map((r, i) => (
            <ReceiptItem key={i} receipt={r} />
          ))}
        </Reveal>
      )}
      {beat.footnote && (
        <Reveal>
          <Footnote text={beat.footnote} marker={sampled} className="mt-5" />
        </Reveal>
      )}
    </div>
  );
}
