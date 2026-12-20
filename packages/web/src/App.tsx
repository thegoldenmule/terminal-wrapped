/**
 * GitHub Wrapped - main app.
 *
 * Two views, both addressed by the URL hash (lib/route.ts):
 *   #/N        the tap-through story, slide N (lib/slides.ts builds the deck)
 *   #/all      "See everything": one scrolling page; #charge-{id} opens it at that offense
 * App owns which Claude sightings are hidden and which share card is selected, so both views agree.
 */

import { MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { GitHubShameId, SightingType, Stats } from './api/types';
import { useStats } from './api/useStats';
import { AllView } from './components/all/AllView';
import { Deck } from './components/deck/Deck';
import { SlideContent, type SlideContext } from './components/deck/SlideContent';
import { ALL_HASH, clampSlide, parseHash, slideHash, slideParam, type Route } from './lib/route';
import { buildSlides, slideNumberOf, storyMarks } from './lib/slides';
import type { ShareSelection } from './share/types';

function LoadingState() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg">
      <div className="text-center" role="status">
        <div className="mx-auto h-12 w-12 rounded-full border-[6px] border-accent border-t-transparent motion-safe:animate-spin" />
        <p className="mt-5 text-lg font-black">Wrapping your year…</p>
      </div>
    </div>
  );
}

function ErrorState({ error }: { error: string | null }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg">
      <div className="max-w-md px-6 text-center">
        <h1 className="mb-3 text-4xl font-black tracking-tight">Couldn't load your Wrapped</h1>
        <p className="text-muted">{error || 'Stats data is not available. Make sure the CLI is running.'}</p>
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
  const [hiddenSightings, setHiddenSightings] = useState<Set<SightingType>>(() => new Set());
  const [selection, setSelection] = useState<ShareSelection>({ card: 'summary' });
  const [route, setRoute] = useState<Route>(routeFromLocation);
  const [lastSlide, setLastSlide] = useState(route.view === 'deck' ? route.slide : 1);
  const label = github?.meta.period.label;
  const brand = label ? `GitHub Wrapped ${label}` : 'GitHub Wrapped';

  const slides = useMemo(() => buildSlides({ github, testimony, hidden: hiddenSightings }), [github, testimony, hiddenSightings]);
  const { marks, byBeat } = useMemo(
    () => (github ? storyMarks(github) : { marks: [], byBeat: new Map<string, number>() }),
    [github],
  );
  const current = route.view === 'deck' ? clampSlide(route.slide, slides.length) : clampSlide(lastSlide, slides.length);

  useEffect(() => {
    document.title = brand;
  }, [brand]);

  useEffect(() => {
    const onHash = () => setRoute(routeFromLocation());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (route.view === 'deck' && route.slide !== lastSlide) setLastSlide(route.slide);

  const goSlide = useCallback((n: number) => {
    window.location.hash = slideHash(n);
  }, []);
  const seeAll = useCallback(() => {
    window.location.hash = ALL_HASH;
  }, []);
  const backToDeck = useCallback(() => {
    window.location.hash = slideHash(current);
  }, [current]);

  const hide = useCallback((type: SightingType) => setHiddenSightings((prev) => new Set(prev).add(type)), []);
  const showHidden = useCallback(() => setHiddenSightings(new Set()), []);
  const shareOffense = useCallback(
    (chargeId: GitHubShameId) => {
      setSelection({ card: 'offense', chargeId });
      const n = slideNumberOf(slides, 'share');
      if (n) goSlide(n);
    },
    [slides, goSlide],
  );

  const ctx: SlideContext = {
    github,
    testimony,
    marks,
    markByBeat: byBeat,
    hiddenSightings,
    onHide: hide,
    onShowHidden: showHidden,
    onNext: () => goSlide(Math.min(current + 1, slides.length)),
    onShareOffense: shareOffense,
    onSeeAll: seeAll,
    selection,
    onSelect: setSelection,
  };

  return (
    <MotionConfig reducedMotion="user">
      {route.view === 'all' ? (
        <AllView
          github={github}
          testimony={testimony}
          brand={brand}
          hiddenSightings={hiddenSightings}
          onHide={hide}
          onShowHidden={showHidden}
          selection={selection}
          onSelect={setSelection}
          onBack={backToDeck}
        />
      ) : (
        <Deck
          slides={slides}
          current={current}
          onGo={goSlide}
          brand={brand}
          onSeeAll={seeAll}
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
