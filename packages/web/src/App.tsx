/**
 * GitHub Wrapped - main app.
 *
 * Two views, both addressed by the URL hash (lib/route.ts):
 *   #/N        the tap-through story, slide N (lib/slides.ts builds the deck)
 *   #/all      "The full damage" (See everything): one scrolling page; #charge-{id} opens it at that offense
 * App also picks what the Share slide opens with: the slide whose "Brag about this" led there, else
 * The Reveal. The pictures of the slides (share/studio.ts) are its too, so both views share them.
 */

import { MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Stats } from './api/types';
import { useStats } from './api/useStats';
import { AllView } from './components/all/AllView';
import { Deck } from './components/deck/Deck';
import { SlideContent, type SlideContext } from './components/deck/SlideContent';
import { clampSlide, parseHash, slideHash, slideParam, type Route } from './lib/route';
import { COPY } from './lib/copy';
import { buildSlides, frameOf, slideNumberOf } from './lib/slides';
import { FIRST_CHOICE } from './share/screens';
import { openStudio } from './share/studio';
import type { ShareChoice } from './share/types';

/** The Reveal's card has landed by then; after that, making pictures disturbs nothing. */
const WARM_UP_MS = 5000;

function LoadingState() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg">
      <div className="text-center" role="status">
        <div className="mx-auto h-12 w-12 rounded-full border-[6px] border-accent border-t-transparent motion-safe:animate-spin" />
        <p className="mt-5 text-lg font-black">{COPY.loading}</p>
      </div>
    </div>
  );
}

function ErrorState({ error }: { error: string | null }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg">
      <div className="max-w-md px-6 text-center">
        <h1 className="mb-3 text-4xl font-black tracking-tight">{COPY.loadErrorTitle}</h1>
        <p className="text-lg font-semibold">{COPY.loadError}</p>
        {error && <p className="mt-3 text-sm text-muted">{error}</p>}
      </div>
    </div>
  );
}

function routeFromLocation(): Route {
  const fromHash = parseHash(window.location.hash);
  if (fromHash) return fromHash;
  const devSlide = import.meta.env.DEV ? slideParam(window.location.search) : null;
  return { view: 'deck', slide: devSlide ?? 1 };
}

function Wrapped({ stats }: { stats: Stats }) {
  const { github, testimony } = stats;
  const [first, setFirst] = useState<ShareChoice>(FIRST_CHOICE);
  // set by "Brag about this", used up by the navigation it starts
  const bragged = useRef<ShareChoice | null>(null);
  const [route, setRoute] = useState<Route>(routeFromLocation);
  const [lastSlide, setLastSlide] = useState(route.view === 'deck' ? route.slide : 1);
  const label = github?.meta.period.label;
  const brand = label ? `GitHub Wrapped ${label}` : 'GitHub Wrapped';

  const slides = useMemo(() => buildSlides({ github, testimony }), [github, testimony]);
  const studio = useMemo(() => (github ? openStudio(github, testimony) : null), [github, testimony]);
  const current = route.view === 'deck' ? clampSlide(route.slide, slides.length) : clampSlide(lastSlide, slides.length);

  useEffect(() => {
    document.title = brand;
  }, [brand]);

  useEffect(() => {
    const onHash = () => {
      setRoute(routeFromLocation());
      setFirst(bragged.current ?? FIRST_CHOICE);
      bragged.current = null;
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.view === 'deck' && route.slide !== lastSlide) setLastSlide(route.slide);

  const goSlide = useCallback((n: number) => {
    window.location.hash = slideHash(n);
  }, []);
  const backToDeck = useCallback(() => {
    window.location.hash = slideHash(current);
  }, [current]);

  const brag = useCallback(() => {
    const n = slideNumberOf(slides, 'share');
    if (!n) return;
    bragged.current = { card: 'slide', key: slides[current - 1].key };
    goSlide(n);
  }, [slides, current, goSlide]);

  // either side of the card, just before Share: the first picture is ready by the time it is wanted
  const onReveal = route.view === 'deck' && frameOf(slides[current - 1]) === 'reveal';
  useEffect(() => {
    if (!onReveal || !studio) return;
    const t = window.setTimeout(() => void studio.picture(FIRST_CHOICE), WARM_UP_MS);
    return () => window.clearTimeout(t);
  }, [onReveal, studio]);

  const ctx: SlideContext = {
    github,
    testimony,
    onNext: () => goSlide(Math.min(current + 1, slides.length)),
    onPrev: () => goSlide(Math.max(current - 1, 1)),
    onBrag: brag,
    share: studio ? { studio, first } : undefined,
  };

  return (
    <MotionConfig reducedMotion="user">
      {route.view === 'all' ? (
        <AllView github={github} testimony={testimony} studio={studio} brand={brand} onBack={backToDeck} />
      ) : (
        <Deck
          slides={slides}
          current={current}
          onGo={goSlide}
          brand={brand}
          render={(slide, headingId) => <SlideContent slide={slide} headingId={headingId} ctx={ctx} />}
        />
      )}
    </MotionConfig>
  );
}

function App() {
  const { stats, loading, error } = useStats();

  if (loading) return <LoadingState />;
  if (error || !stats) return <ErrorState error={error} />;
  return <Wrapped stats={stats} />;
}

export default App;
