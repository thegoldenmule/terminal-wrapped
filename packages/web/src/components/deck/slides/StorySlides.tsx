/**
 * The opening run: cold open, "Nothing to make fun of yet" (no GitHub), Episodes (the opening
 * headline over the calendar, busiest days lit), The Day, The Announcement and Top Artists.
 * Story text comes from the CLI; the post and the chart captions are the page's own.
 */

import { useMemo } from 'react';
import type { GitHubStats, StoryBeat } from '../../../api/types';
import type { Announcement } from '../../../lib/announcement';
import type { ArtistRow } from '../../../lib/artists';
import { busiestDays } from '../../../lib/calendar';
import { splitHeadline } from '../../../lib/charges';
import { COPY, notViewerLine } from '../../../lib/copy';
import { pluralize } from '../../../lib/format';
import { formatDateSpan } from '../../../lib/period';
import { Footnote } from '../../evidence/Footnote';
import { CountUpText } from '../../motion/CountUp';
import { CalendarSpine } from '../../story/CalendarSpine';
import { RichText } from '../../text/RichText';
import { Eyebrow, Reveal, SlideHeading } from '../parts';
import { DISPLAY, LEAD, PRIMARY } from '../styles';

/** A headline that starts with a number gets the big count-up; anything else is display type. */
function BigHeadline({ id, text, star = false, size = 'lg' }: { id: string; text: string; star?: boolean; size?: 'lg' | 'md' }) {
  const { lead, rest } = splitHeadline(text);
  const mark = star ? (
    <span aria-hidden="true" className="align-top text-[0.4em] text-muted">
      *
    </span>
  ) : null;
  if (!lead) {
    return (
      <Reveal>
        <SlideHeading id={id} className={`mt-5 ${DISPLAY}`}>
          {text}
          {mark}
        </SlideHeading>
      </Reveal>
    );
  }
  const big =
    size === 'lg'
      ? 'text-[clamp(3.5rem,min(18vw,17vh),9rem)]'
      : 'text-[clamp(3rem,min(14vw,13vh),7rem)]';
  return (
    <SlideHeading id={id} className="mt-5">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        <Reveal as="span" pop className={`block font-black leading-[0.85] tracking-tighter tabular-nums ${big}`}>
          <CountUpText text={lead} />
          {mark}
        </Reveal>
        {rest && (
          <Reveal as="span" className="mt-2 block font-black leading-[1.02] tracking-tight text-[clamp(1.6rem,min(5.5vw,5.5vh),3rem)]">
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
        <Reveal as="span" pop className="block font-black leading-[0.85] tracking-tighter tabular-nums text-accent text-[clamp(5rem,min(30vw,30vh),16rem)]">
          <span aria-hidden="true">{label ?? 'Wrapped'}</span>
        </Reveal>
      </SlideHeading>
      {github && (
        <>
          <Reveal as="p" className="mt-6 break-all text-3xl font-black sm:text-4xl">
            @{github.meta.login}
          </Reveal>
          <Reveal as="p" className="mt-1 text-sm font-semibold text-muted">
            {formatDateSpan(github.meta.period.from, github.meta.period.to)}
          </Reveal>
          <Reveal as="p" className={`mt-6 max-w-xl ${LEAD}`}>
            {github.meta.period.kind === 'custom' ? COPY.introLinePeriod : COPY.introLineYear}
          </Reveal>
        </>
      )}
      {other && (
        <Reveal as="p" className="mt-3 max-w-md text-base font-semibold text-muted">
          {notViewerLine(github.meta.login)}
        </Reveal>
      )}
      <Reveal className="mt-9">
        <button type="button" onClick={onStart} className={PRIMARY}>
          {COPY.start} <span aria-hidden="true">→</span>
        </button>
      </Reveal>
    </div>
  );
}

export function ConnectSlide({ headingId, hasClaude }: { headingId: string; hasClaude: boolean }) {
  return (
    <div>
      <Reveal>
        <SlideHeading id={headingId} className={DISPLAY}>
          {COPY.noGitHubTitle}
        </SlideHeading>
      </Reveal>
      <Reveal as="p" className={`mt-6 ${LEAD}`}>
        {COPY.noGitHubRun}
      </Reveal>
      <Reveal>
        <pre data-no-advance className="mt-4 w-fit max-w-full select-text overflow-x-auto rounded-2xl bg-panel px-5 py-4 font-mono text-xl font-bold">
          gh auth login
        </pre>
      </Reveal>
      <Reveal as="p" className={`mt-4 ${LEAD}`}>
        {COPY.noGitHubAfter}
      </Reveal>
      {hasClaude && (
        <Reveal as="p" className="mt-8 text-lg font-semibold text-muted">
          {COPY.noGitHubClaude}
        </Reveal>
      )}
    </div>
  );
}

export function EpisodesSlide({ github, headingId }: { github: GitHubStats; headingId: string }) {
  const { opening } = github.story;
  const lit = useMemo(() => busiestDays(github.calendar), [github.calendar]);
  const sampled = opening.basis === 'sample';
  return (
    <div className="min-w-0">
      <BigHeadline id={headingId} text={opening.headline} star={sampled} />
      {opening.body && (
        <Reveal>
          <RichText as="p" text={opening.body} className={`mt-4 ${LEAD}`} />
        </Reveal>
      )}
      {github.calendar.length > 0 && (
        <Reveal className="mt-8 min-w-0">
          <CalendarSpine calendar={github.calendar} marks={[]} period={github.meta.period} lit={lit} bare />
          <p className="mt-2 text-xs font-semibold text-muted">
            Lit: your busiest {lit.size} {pluralize(lit.size, 'day')}, which did half the work.
          </p>
        </Reveal>
      )}
      {sampled && (
        <Reveal>
          <Footnote text={COPY.sampleNote} marker className="mt-4" />
        </Reveal>
      )}
    </div>
  );
}

export function DaySlide({ beat, headingId }: { beat: StoryBeat; headingId: string }) {
  const sampled = beat.basis === 'sample' && !!beat.footnote;
  return (
    <div className="min-w-0">
      <BigHeadline id={headingId} text={beat.headline} star={sampled} size="md" />
      {beat.body && (
        <Reveal>
          <RichText as="p" text={beat.body} className={`mt-6 ${LEAD}`} />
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

export function AnnouncementSlide({
  post,
  login,
  headingId,
}: {
  post: Announcement;
  login: string;
  headingId: string;
}) {
  return (
    <div className="min-w-0">
      <Reveal pop>
        <article className="mx-auto max-w-xl rounded-3xl bg-panel p-5 sm:p-7">
          <header className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-fg text-xl font-black text-bg">
              {login.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-black">
                @{login} <span className="font-semibold text-muted">· 1st</span>
              </span>
              <span className="block text-sm font-semibold text-muted">Thought leader · Open to work on main</span>
            </span>
          </header>
          <SlideHeading id={headingId} className="mt-5 text-[clamp(1.35rem,min(5vw,4.2vh),2rem)] font-bold leading-snug">
            <RichText text={post.text} />
          </SlideHeading>
          <footer className="mt-5 border-t border-line pt-3">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-base font-bold">
              {post.applause ? <span>{post.applause}</span> : <span aria-hidden="true">👏 💡 ❤️</span>}
              <span className="text-sm font-semibold text-muted">Like · Comment · Repost</span>
            </p>
          </footer>
        </article>
      </Reveal>
      {post.caption && (
        <Reveal as="p" className={`mx-auto mt-6 max-w-xl ${LEAD}`}>
          {post.caption}
        </Reveal>
      )}
    </div>
  );
}

export function ArtistsSlide({ rows, heading, headingId }: { rows: ArtistRow[]; heading: string; headingId: string }) {
  return (
    <div className="min-w-0">
      <Reveal>
        <Eyebrow>Your top artists</Eyebrow>
      </Reveal>
      <Reveal>
        <SlideHeading id={headingId} className="mt-4 font-black leading-[0.95] tracking-tight text-[clamp(2rem,min(7vw,7vh),4rem)]">
          {heading}
        </SlideHeading>
      </Reveal>
      <Reveal className="mt-6">
        <ol className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.repo} className="flex min-w-0 items-center gap-4 rounded-2xl bg-panel px-4 py-2">
              <span className="w-10 shrink-0 text-3xl font-black tabular-nums sm:text-4xl">{r.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-base font-black sm:text-lg" title={r.repo}>
                  {r.repo}
                </span>
                <span className="block text-sm font-semibold text-muted sm:text-base">
                  <span className="tabular-nums">
                    {r.months} {pluralize(r.months, 'month')} at No. 1
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">. </span>
                  {r.caption}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </Reveal>
    </div>
  );
}
