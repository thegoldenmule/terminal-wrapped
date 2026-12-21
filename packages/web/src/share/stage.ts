/**
 * The stage: this same page, loaded in a hidden frame of a fixed size, showing one slide of the deck
 * the way it looks once everything has landed. It exists to be photographed (snapshot.ts); studio.ts
 * runs it from the outside. The slides are the real components and know nothing about it, so a new
 * slide needs nothing here.
 *
 * The frame has its own window, so a slide's breakpoints, vw/vh and measurements all come out for the
 * frame's size, whatever the user's screen. In here reduced motion is always on, which every slide
 * answers with its finished state.
 *
 * The frame's `data-slide-stage` says what for: "image", or "page" for the slideshow. A page has no
 * scrollbar to fall back on, so a slide with too much for one gets a larger window of the same shape
 * and comes out a little smaller.
 */

import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { snapshot } from './snapshot.ts';
import { StageSlide, type StageJob } from './StageSlide';
import './stage.css';

export interface StageWindow extends Window {
  photograph?(job: StageJob): Promise<string>;
}

/** Slides measure themselves and lay out again: done once two frames in a row change nothing. */
async function settled(): Promise<void> {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  let before = '';
  for (let i = 0; i < 30; i++) {
    await frame();
    await frame();
    const now = document.body.innerHTML;
    if (now === before) return;
    before = now;
  }
}

/** How much wider a page's window gets at a time, and at most, in CSS px. */
const WIDEN = 30;
const WIDEST = 780;

const overflows = () => [...document.querySelectorAll('.slide-scroll')].some((el) => el.scrollHeight > el.clientHeight + 1);

export function openStage(root: HTMLElement): void {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    if (!query.includes('prefers-reduced-motion')) return matchMedia(query);
    const always = matchMedia('all');
    return query.includes('no-preference') ? matchMedia('not all') : always;
  };
  const frame = window.frameElement as HTMLIFrameElement;
  const page = frame.dataset.slideStage === 'page';
  document.body.dataset.stage = frame.dataset.slideStage;
  const react = createRoot(root);
  const { innerWidth, innerHeight } = window;
  const resize = (width: number) => {
    frame.style.width = `${width}px`;
    frame.style.height = `${Math.round((width * innerHeight) / innerWidth)}px`;
  };
  (window as StageWindow).photograph = async (job) => {
    for (let width = innerWidth; ; width += WIDEN) {
      if (page) resize(width);
      flushSync(() => react.render(createElement(StageSlide, { key: `${job.slide.key} ${width}`, ...job, page })));
      await settled();
      if (!page || width + WIDEN > WIDEST || !overflows()) return snapshot(document);
    }
  };
}
