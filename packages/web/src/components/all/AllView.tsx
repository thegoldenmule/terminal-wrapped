/**
 * "See everything" (#/all): one scrolling page. The year (opening, calendar, every beat with its
 * teasers, the closing line, the data notice), Claude's notes, every offense with expandable
 * receipts, the score and personality, and the share section. `#charge-{id}` opens this view at
 * that offense (useAnchorTarget). A button returns to the story.
 */

import { useEffect, type CSSProperties } from 'react';
import type { GitHubShameId, GitHubStats, ShameItem, SightingType, Testimony } from '../../api/types';
import { wrongTallyLine } from '../../lib/charges';
import { formatNumber, pluralize } from '../../lib/format';
import { themeVars } from '../../lib/palette';
import { formatDateSpan, formatDateTime } from '../../lib/period';
import { PERSONA_HEADING, RESOLUTION_LABEL, storyMarks } from '../../lib/slides';
import { ShareSection } from '../../share/ShareSection';
import type { ShareSelection } from '../../share/types';
import { Footnote } from '../evidence/Footnote';
import { Section } from '../layout/Section';
import { OffenseList } from '../offenses/OffenseList';
import { ShameMeter } from '../score/ShameMeter';
import { BeatCard } from '../story/BeatCard';
import { BeatTeaser } from '../story/BeatTeaser';
import { CalendarSpine } from '../story/CalendarSpine';
import { DataNotice } from '../story/DataNotice';
import { FlingStrip } from '../story/FlingStrip';
import { BleepedText } from '../text/BleepedText';
import { RichText } from '../text/RichText';

export interface AllViewProps {
  github?: GitHubStats;
  testimony?: Testimony;
  brand: string;
  hiddenSightings: ReadonlySet<SightingType>;
  onHide(type: SightingType): void;
  onShowHidden(): void;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
  onBack(): void;
}

const PILL = 'focus-ring inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-black transition-transform active:scale-95';

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function Hero({ github, testimony }: { github?: GitHubStats; testimony?: Testimony }) {
  if (!github) {
    return (
      <div style={themeVars('violet') as CSSProperties} className="bg-bg text-fg">
        <div className="mx-auto max-w-5xl px-5 py-16 sm:px-8 md:py-24">
          <h1 className="text-5xl font-black tracking-tight md:text-7xl">Connect GitHub to get your Wrapped.</h1>
          <p className="mt-6 text-xl font-semibold">
            Install <span className="font-mono font-black">gh</span>, sign in, then run this again:
          </p>
          <pre className="mt-4 w-fit max-w-full overflow-x-auto rounded-2xl bg-panel px-5 py-4 font-mono text-xl font-bold">gh auth login</pre>
          {testimony && <p className="mt-6 text-lg font-semibold text-muted">Meanwhile, Claude has notes. Scroll down.</p>}
        </div>
      </div>
    );
  }
  const { period, login, isViewer } = github.meta;
  const { totals } = github;
  const review = [
    totals.contributions != null ? { n: totals.contributions, label: pluralize(totals.contributions, 'contribution') } : null,
    totals.commits != null ? { n: totals.commits, label: pluralize(totals.commits, 'commit') } : null,
    totals.prsMerged != null ? { n: totals.prsMerged, label: `${pluralize(totals.prsMerged, 'PR')} merged` } : null,
  ].filter((r): r is { n: number; label: string } => r !== null && r.n > 0);
  return (
    <div style={themeVars('violet') as CSSProperties} className="overflow-hidden bg-bg text-fg">
      <div className="relative mx-auto max-w-5xl px-5 py-14 sm:px-8 md:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-shape" />
        <h1 className="relative">
          <span className="block text-sm font-black uppercase tracking-[0.25em]">GitHub Wrapped</span>
          <span className="mt-2 block font-black leading-[0.85] tracking-tighter text-[clamp(5rem,20vw,11rem)]">{period.label}</span>
        </h1>
        <p className="relative mt-5 break-all text-3xl font-black">@{login}</p>
        <p className="relative mt-1 text-lg font-semibold text-muted">{formatDateSpan(period.from, period.to)}</p>
        {!isViewer && <p className="relative mt-3 text-base text-muted">@{login} is another account, not the one signed in to gh.</p>}
        {review.length > 0 && (
          <dl className="relative mt-10 grid grid-cols-3 gap-3">
            {review.map((r) => (
              <div key={r.label} className="min-w-0 rounded-2xl bg-panel px-3 py-4 sm:px-5">
                <dt className="sr-only">{r.label}</dt>
                <dd>
                  <span className="block text-2xl font-black tabular-nums sm:text-4xl">{formatNumber(r.n)}</span>
                  <span className="mt-1 block break-words text-[10px] font-bold uppercase tracking-[0.04em] text-muted sm:text-sm sm:tracking-[0.12em]">{r.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

function Year({ github }: { github: GitHubStats }) {
  const { story, calendar, meta } = github;
  const { marks, byBeat } = storyMarks(github);
  const charges = new Map<string, ShameItem>(github.shame.items.map((i) => [i.id, i]));
  return (
    <Section id="year" eyebrow="Your year" title={meta.period.kind === 'custom' ? 'The period' : 'The year'}>
      <p className="max-w-4xl text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
        {story.opening.headline}
        {story.opening.basis === 'sample' && (
          <span aria-hidden="true" className="text-muted">
            *
          </span>
        )}
      </p>
      {story.opening.body && <RichText as="p" text={story.opening.body} className="mt-4 text-2xl font-semibold text-muted md:text-3xl" />}
      {calendar.length > 0 && (
        <div className="mt-12">
          <CalendarSpine calendar={calendar} marks={marks} period={meta.period} />
        </div>
      )}
      <div className="mt-14 space-y-14">
        {story.acts.map((act) => {
          const full = act.beats.filter((b) => b.kind === 'full');
          const teasers = act.beats.filter((b) => b.kind === 'teaser');
          return (
            <section key={act.id} aria-labelledby={`act-${act.id}`} className="grid gap-6 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-10">
              <header>
                <h3 id={`act-${act.id}`} className="text-3xl font-black tracking-tight">
                  {act.title}
                </h3>
                <p className="mt-2 text-base font-semibold text-muted">{act.intro}</p>
              </header>
              <div className="min-w-0 space-y-5">
                {act.id === 'flings' && calendar.length > 0 && story.months.length > 0 && <FlingStrip months={story.months} />}
                {full.length > 0 && (
                  <div className={`grid gap-4 ${full.length > 1 ? 'lg:grid-cols-2' : ''}`}>
                    {full.map((beat) => (
                      <BeatCard key={beat.id} beat={beat} mark={byBeat.get(beat.id)} />
                    ))}
                  </div>
                )}
                {teasers.map((beat) => (
                  <BeatTeaser key={beat.id} beat={beat} charge={beat.chargeId ? charges.get(beat.chargeId) : undefined} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {story.closing && <p className="mt-14 border-t border-line pt-8 text-2xl font-black md:text-3xl">{story.closing}</p>}
      <div className="mt-10">
        <DataNotice github={github} />
      </div>
    </Section>
  );
}

function Claude({
  testimony,
  hidden,
  onHide,
  onShowHidden,
}: {
  testimony: Testimony;
  hidden: ReadonlySet<SightingType>;
  onHide(type: SightingType): void;
  onShowHidden(): void;
}) {
  const shown = testimony.sightings.filter((s) => !hidden.has(s.type));
  const hiddenCount = testimony.sightings.length - shown.length;
  const focusSection = () => requestAnimationFrame(() => document.getElementById('claude')?.focus({ preventScroll: true }));
  return (
    <Section
      id="claude"
      eyebrow="Sightings"
      title="Claude has notes."
      subtitle={<p>{formatDateSpan(testimony.observed.from, testimony.observed.to)}. Earlier chats weren't kept.</p>}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((s) => (
          <article key={s.type} className="flex min-w-0 flex-col rounded-2xl bg-panel p-5 md:p-6">
            <h3 className="text-xs font-black uppercase tracking-[0.25em] text-muted">{s.title}</h3>
            <blockquote className="mt-4 break-words text-2xl font-black leading-snug">
              {s.quote ? (
                <>
                  <span aria-hidden="true">“</span>
                  <BleepedText text={s.quote} />
                  <span aria-hidden="true">”</span>
                </>
              ) : (
                <span className="font-mono text-lg text-muted">[withheld]</span>
              )}
            </blockquote>
            <p className="mt-4 text-base">
              <span className="font-black">Claude: </span>
              {s.caption}
            </p>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-5">
              <p className="text-xs text-muted">
                {s.metric && <span className="mr-2 font-bold tabular-nums text-fg">{s.metric}</span>}
                <time dateTime={s.at}>{formatDateTime(s.at)}</time>
              </p>
              <button
                type="button"
                onClick={() => {
                  onHide(s.type);
                  focusSection();
                }}
                aria-label={`Hide this: ${s.title}`}
                className="focus-ring rounded-md px-2 py-1 text-xs font-bold text-muted underline underline-offset-4 hover:text-fg"
              >
                Hide this
              </button>
            </div>
          </article>
        ))}
      </div>
      {hiddenCount > 0 && (
        <p className="mt-5 text-sm text-muted">
          {hiddenCount} hidden.{' '}
          <button
            type="button"
            onClick={() => {
              onShowHidden();
              focusSection();
            }}
            className="focus-ring rounded-sm font-bold text-fg underline underline-offset-4"
          >
            Show hidden
          </button>
        </p>
      )}
    </Section>
  );
}

function Personality({ github }: { github: GitHubStats }) {
  const { shame } = github;
  const { persona } = shame;
  const clean = persona.id === 'clean';
  const tally = clean || shame.items.length === 0 ? null : wrongTallyLine(shame.wrongTally);
  return (
    <div style={themeVars('pink') as CSSProperties} className="bg-bg text-fg">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <Section id="personality" title={PERSONA_HEADING}>
          <div className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-14">
            <div className="rounded-3xl bg-panel px-6 pb-8 pt-10">
              <ShameMeter score={shame.score} label={shame.scoreLabel} />
            </div>
            <div className="min-w-0">
              <p className="break-words text-5xl font-black leading-[0.95] tracking-tighter md:text-7xl">{persona.name}</p>
              <p className="mt-3 text-xl font-semibold md:text-2xl">{persona.line}</p>
              {persona.sideOf && !clean && (
                <p className="mt-2 text-base font-semibold text-muted">
                  with a side of <span className="font-black text-fg">{persona.sideOf}</span>
                </p>
              )}
              <div className="mt-8 rounded-2xl bg-panel p-5">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-muted">{RESOLUTION_LABEL}</p>
                <p className="mt-1 text-xl font-black md:text-2xl">{persona.sentence}</p>
              </div>
            </div>
          </div>
          {(shame.callbacks.length > 0 || tally) && (
            <div className="mt-10 space-y-2 border-t border-line pt-8">
              {shame.callbacks.map((line, i) => (
                <p key={i} className="text-lg font-semibold text-muted">
                  {line}
                </p>
              ))}
              {tally && <RichText as="p" text={tally} className="pt-2 text-base" />}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

export function AllView({ github, testimony, brand, hiddenSightings, onHide, onShowHidden, selection, onSelect, onBack }: AllViewProps) {
  useEffect(() => {
    if (!window.location.hash.startsWith('#charge-')) window.scrollTo(0, 0);
  }, []);

  const share = (chargeId: GitHubShameId) => {
    onSelect({ card: 'offense', chargeId });
    requestAnimationFrame(() => {
      const el = document.getElementById('share');
      if (!el) return;
      el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    });
  };

  const items = github?.shame.items ?? [];
  return (
    <div className="min-h-screen overflow-x-clip bg-bg text-fg">
      <nav aria-label="Page" className="sticky top-0 z-20 border-b border-line bg-bg">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-5 sm:px-8">
          <p className="min-w-0 truncate text-xs font-black uppercase tracking-[0.2em] sm:text-sm">{brand}</p>
          <button type="button" onClick={onBack} aria-label="Back to the story" className={`${PILL} shrink-0 bg-fg text-bg`}>
            <span aria-hidden="true">←</span> Back<span className="hidden sm:inline"> to the story</span>
          </button>
        </div>
      </nav>
      <main>
        <Hero github={github} testimony={testimony} />
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          {github && <Year github={github} />}
          {testimony && <Claude testimony={testimony} hidden={hiddenSightings} onHide={onHide} onShowHidden={onShowHidden} />}
          {github && (
            <Section
              id="offenses"
              eyebrow="The roast"
              title={items.length > 0 ? `${items.length} ${pluralize(items.length, 'offense')}` : 'Squeaky clean.'}
              subtitle={items.length > 0 ? 'Worst first. Open any one for every receipt.' : 'Suspicious, but clean.'}
            >
              {items.length > 0 && <OffenseList items={items} onShare={share} />}
              {items.some((i) => i.basis === 'sample') && (
                <Footnote text="Numbers marked * come from what GitHub let us read." marker className="mt-8" />
              )}
            </Section>
          )}
        </div>
        {github && <Personality github={github} />}
        {github && (
          <div className="mx-auto max-w-5xl px-5 sm:px-8">
            <ShareSection
              github={github}
              testimony={testimony}
              hiddenSightings={hiddenSightings}
              selection={selection}
              onSelect={onSelect}
            />
          </div>
        )}
      </main>
      <footer className="border-t border-line px-5 py-8 text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted">
        <p>GitHub Wrapped · made on this machine, stays on this machine</p>
        {github && !github.meta.isViewer && (
          <p className="mt-2 normal-case tracking-normal">@{github.meta.login} is another account, not the one signed in to gh.</p>
        )}
        <button type="button" onClick={onBack} className="focus-ring mt-4 rounded-sm font-bold normal-case tracking-normal text-fg underline underline-offset-4">
          Back to the story
        </button>
      </footer>
    </div>
  );
}
