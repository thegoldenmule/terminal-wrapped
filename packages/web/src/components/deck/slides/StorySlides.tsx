/**
 * The opening run: cold open, "Nothing to make fun of yet" (no GitHub), Episodes (the opening
 * headline over the calendar, busiest days lit) and The Announcement.
 * Story text comes from the CLI; the post is the page's own.
 */

import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import type { GitHubStats } from '../../../api/types';
import type { Announcement } from '../../../lib/announcement';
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
        <SlideHeading id={id} className={`mt-5 ${DISPLAY}`}>
          {text}
          {mark}
        </SlideHeading>
      </Reveal>
    );
  }
  const big = 'text-[clamp(3.5rem,min(18vw,17vh),9rem)]';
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

/**
 * The translation under the post, already open: it slides in after a beat. Reduced motion: at once.
 */
function Translation({ text }: { text: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      transition={{ delay: 0.9, duration: 0.45, ease: 'easeOut' }}
      className="overflow-hidden"
    >
      <p className="mt-2 border-l-4 border-fg pl-4 font-serif text-[clamp(1.5rem,min(6vw,4.8vh),2.4rem)] italic leading-snug">
        <span className="sr-only">Translation: </span>
        <span aria-hidden="true">“</span>
        {text}
        <span aria-hidden="true">”</span>
      </p>
    </motion.div>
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
  const [first, ...rest] = post.lines;
  const body = 'text-[clamp(1.2rem,min(4.6vw,3.6vh),1.75rem)] font-bold leading-snug';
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
          <SlideHeading id={headingId} className={`mt-5 ${body}`}>
            <RichText text={first} />
          </SlideHeading>
          {rest.map((line) => (
            <RichText key={line} as="p" text={line} className={`mt-3 ${body}`} />
          ))}
          <div className="mt-5 border-t border-line pt-3">
            <p className="text-sm font-bold text-muted">
              See translation <span aria-hidden="true">▾</span>
            </p>
            <Translation text={post.translation} />
          </div>
        </article>
      </Reveal>
    </div>
  );
}
