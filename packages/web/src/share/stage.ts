/**
 * The stage: this same page, loaded in a hidden frame of a fixed size, showing one slide of the deck
 * the way it looks once everything has landed. It exists to be photographed (snapshot.ts); studio.ts
 * runs it from the outside. The slides are the real components and know nothing about it, so a new
 * slide needs nothing here.
 *
 * The frame has its own window, so a slide's breakpoints, vw/vh and measurements all come out for the
 * frame's size, whatever the user's screen. In here reduced motion is always on, which every slide
 * answers with its finished state.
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

export function openStage(root: HTMLElement): void {
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    if (!query.includes('prefers-reduced-motion')) return matchMedia(query);
    const always = matchMedia('all');
    return query.includes('no-preference') ? matchMedia('not all') : always;
  };
  document.body.dataset.stage = '';
  const react = createRoot(root);
  (window as StageWindow).photograph = async (job) => {
    flushSync(() => react.render(createElement(StageSlide, { key: job.slide.key, ...job })));
    await settled();
    return snapshot(document);
  };
}
