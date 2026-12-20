/**
 * The tap-through story. One slide at a time, full viewport height.
 *
 * Advance: tap the right 2/3 or the left 1/3 of a slide, →/←, Space, PageDown/PageUp, Home/End,
 * a horizontal swipe, or the ‹ › buttons. Buttons, links and form controls inside a slide never
 * advance, nor does anything inside [data-no-advance]. A swipe starting in [data-no-swipe] (the
 * calendar) scrolls that element instead. No auto-advance.
 *
 * The parent owns the slide number (it lives in the URL). On every change focus moves to the new
 * slide's heading and a live region announces "Slide 7 of 22: {heading}".
 */

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { themeVars } from '../../lib/palette';
import { headingIdFor, type Slide } from '../../lib/slides';
import { SlideFrame } from './SlideFrame';

export interface DeckProps {
  slides: Slide[];
  /** 1-based, already clamped */
  current: number;
  onGo(n: number): void;
  /** "GitHub Wrapped 2026" */
  brand: string;
  onSeeAll(): void;
  render(slide: Slide, headingId: string): ReactNode;
}

const INTERACTIVE = 'a,button,input,select,textarea,label,summary,details,canvas,[role="button"],[role="radio"],[data-no-advance]';
const SWIPE_PX = 50;
const DRAG_PX = 10;
const WIDE = new Set<Slide['kind']>(['share', 'offense-rest', 'calendar', 'offense']);

export function Deck({ slides, current, onGo, brand, onSeeAll, render }: DeckProps) {
  const reduce = useReducedMotion();
  const count = slides.length;
  const slide = slides[current - 1];
  const [announce, setAnnounce] = useState('');
  const [shown, setShown] = useState(current);
  const [dir, setDir] = useState(1);
  if (shown !== current) {
    setDir(current > shown ? 1 : -1);
    setShown(current);
  }
  const mounted = useRef(false);
  const pointer = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const swiped = useRef(false);

  const go = useCallback((n: number) => onGo(Math.min(Math.max(1, n), count)), [onGo, count]);
  const next = useCallback(() => current < count && go(current + 1), [current, count, go]);
  const prev = useCallback(() => current > 1 && go(current - 1), [current, go]);

  // Focus and announce on every change (not on first load: the page should not open on a focus ring).
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const raf = requestAnimationFrame(() => {
      setAnnounce(`Slide ${current} of ${count}: ${slide.heading}`);
      document.querySelector<HTMLElement>(`[data-slide="${slide.key}"] [data-slide-heading]`)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- announce only when the slide changes
  }, [slide.key, current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input,textarea,select,[contenteditable="true"]')) return;
      const onControl = !!t?.closest('a,button,summary,label,[role="radio"]');
      const ownsArrows = !!t?.closest('[data-no-swipe]');
      switch (e.key) {
        case 'ArrowRight':
          if (ownsArrows) return;
          next();
          break;
        case 'ArrowLeft':
          if (ownsArrows) return;
          prev();
          break;
        case ' ':
          if (onControl) return;
          if (e.shiftKey) prev();
          else next();
          break;
        case 'PageDown':
          next();
          break;
        case 'PageUp':
          prev();
          break;
        case 'Home':
          if (onControl || ownsArrows) return;
          go(1);
          break;
        case 'End':
          if (onControl || ownsArrows) return;
          go(count);
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, go, count]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swiped.current = false;
    const t = e.target as Element;
    pointer.current = { x: e.clientX, y: e.clientY, ignore: !!t.closest('[data-no-swipe],input,textarea,select') };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = pointer.current;
    pointer.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    // A drag (scrolling the calendar, selecting text) is not a tap: swallow the click that follows.
    if (Math.hypot(dx, dy) > DRAG_PX) swiped.current = true;
    if (start.ignore) return;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      swiped.current = true;
      if (dx < 0) next();
      else prev();
    }
  };
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    const t = e.target as Element;
    if (t.closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX < rect.left + rect.width / 3) prev();
    else next();
  };

  return (
    <main className="fixed inset-0 h-[100dvh] overflow-hidden bg-bg text-fg" style={themeVars(slide.theme) as CSSProperties} aria-label={brand}>
      <div
        className="absolute inset-0 select-none sm:select-text"
        style={{ touchAction: 'pan-y' }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          pointer.current = null;
        }}
        onClick={onClick}
      >
        <AnimatePresence initial={false} custom={dir}>
          <SlideFrame
            key={slide.key}
            slideKey={slide.key}
            theme={slide.theme}
            headingId={headingIdFor(slide)}
            index={current - 1}
            dir={dir}
            wide={WIDE.has(slide.kind)}
          >
            {render(slide, headingIdFor(slide))}
          </SlideFrame>
        </AnimatePresence>
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="flex gap-1" aria-hidden="true">
          {slides.map((s, i) => (
            <span key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
              <motion.span
                className="block h-full origin-left rounded-full bg-fg"
                initial={false}
                animate={{ scaleX: i < current ? 1 : 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.35, ease: 'easeOut' }}
              />
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs font-black uppercase tracking-[0.2em] sm:text-sm">{brand}</p>
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <p className="px-1 text-xs font-bold tabular-nums text-muted sm:text-sm">
              <span className="sr-only">Slide </span>
              {current}
              <span aria-hidden="true"> / </span>
              <span className="sr-only"> of </span>
              {count}
            </p>
            <button
              type="button"
              onClick={onSeeAll}
              aria-label="See everything"
              className="focus-ring rounded-full px-2 py-1.5 text-xs font-bold underline-offset-4 hover:underline sm:px-3 sm:text-sm"
            >
              <span className="sm:hidden">All</span>
              <span className="hidden sm:inline">See everything</span>
            </button>
            <button
              type="button"
              onClick={onSeeAll}
              aria-label="Close the story and see everything"
              className="focus-ring flex h-9 w-9 items-center justify-center rounded-full text-xl font-bold leading-none hover:bg-fg hover:text-bg"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Slides" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-between p-3 sm:p-6">
        <button
          type="button"
          onClick={prev}
          disabled={current <= 1}
          aria-label="Previous slide"
          className="focus-ring pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border-2 border-fg text-xl font-black transition-opacity hover:bg-fg hover:text-bg disabled:opacity-0"
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          onClick={next}
          disabled={current >= count}
          aria-label="Next slide"
          className="focus-ring pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-fg text-xl font-black text-bg transition-opacity hover:scale-105 disabled:opacity-0"
        >
          <span aria-hidden="true">›</span>
        </button>
      </nav>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </p>
    </main>
  );
}
