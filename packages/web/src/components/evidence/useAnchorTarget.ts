/**
 * Deep-link behaviour for an element with id `anchorId`.
 *
 * On mount and on every `hashchange`, if location.hash targets the element it calls `onTarget`
 * (e.g. to expand), scrolls the element to the centre, focuses it and, once the scroll has
 * settled with the element in view, flashes for 1.2s. Clicking a link to the same hash again
 * re-fires because links set the hash and we also listen for clicks on same-hash anchors.
 */

import { useEffect, useRef, useState } from 'react';

const FLASH_MS = 1200;
const SCROLL_DELAY_MS = 60;
const SETTLE_TIMEOUT_MS = 3000;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function useAnchorTarget<T extends HTMLElement>(anchorId: string, onTarget?: () => void) {
  const ref = useRef<T>(null);
  const [flash, setFlash] = useState(false);
  const onTargetRef = useRef(onTarget);
  useEffect(() => {
    onTargetRef.current = onTarget;
  });

  useEffect(() => {
    let flashTimer: number | undefined;
    let scrollTimer: number | undefined;
    let settleRaf: number | undefined;
    const startFlash = () => {
      setFlash(true);
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => setFlash(false), FLASH_MS);
    };
    const flashWhenSettled = () => {
      const started = performance.now();
      let lastTop = Number.NaN;
      let stable = 0;
      const tick = () => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const inView = r.bottom > 0 && r.top < window.innerHeight;
        stable = Math.abs(r.top - lastTop) < 1 ? stable + 1 : 0;
        lastTop = r.top;
        if ((inView && stable >= 3) || performance.now() - started > SETTLE_TIMEOUT_MS) {
          startFlash();
          return;
        }
        settleRaf = window.requestAnimationFrame(tick);
      };
      window.cancelAnimationFrame(settleRaf ?? 0);
      settleRaf = window.requestAnimationFrame(tick);
    };
    const go = () => {
      onTargetRef.current?.();
      // Deferred so an expansion renders and a native fragment jump starts first.
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        const el = ref.current;
        if (!el) return;
        el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
        el.focus({ preventScroll: true });
        flashWhenSettled();
      }, SCROLL_DELAY_MS);
    };
    const check = () => {
      if (window.location.hash === `#${anchorId}`) go();
    };
    // A link to the hash we are already on does not fire hashchange.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (a && a.getAttribute('href') === `#${anchorId}` && window.location.hash === `#${anchorId}`) {
        e.preventDefault();
        go();
      }
    };
    const raf = window.requestAnimationFrame(check);
    window.addEventListener('hashchange', check);
    document.addEventListener('click', onClick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.cancelAnimationFrame(settleRaf ?? 0);
      window.removeEventListener('hashchange', check);
      document.removeEventListener('click', onClick);
      window.clearTimeout(flashTimer);
      window.clearTimeout(scrollTimer);
    };
  }, [anchorId]);

  return { ref, flash };
}
