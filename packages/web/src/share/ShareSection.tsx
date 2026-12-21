/**
 * Pick any slide of the deck and share it as an image: the picture large, a row of thumbnails under
 * it, then the buttons. The last slide and See everything both show it, and each brings its own
 * heading.
 *
 * The preview is the file itself (studio.ts), so what is saved is what is shown. Nothing is made
 * until the section is near the screen; then the chosen picture first and the thumbnails after it,
 * one at a time.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { PRIMARY, SECONDARY } from '../components/deck/styles';
import { themeVars } from '../lib/palette';
import { SHARE_COPY } from './copy.ts';
import { cardTheme } from './layout.ts';
import { choiceFilename, choiceId, choiceName, choiceText, sharedSlides } from './screens.ts';
import type { Picture, Studio } from './studio';
import type { ShareChoice } from './types';

const COMPACT = 'max-sm:px-4 max-sm:text-sm';

function canCopyImage(): boolean {
  return typeof window.ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
}

/** True from the first time the element is within a screen of being seen. */
function useNear() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '100%' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, near };
}

export interface ShareSectionProps {
  studio: Studio;
  /** what to show first; a new value is shown when it arrives */
  first: ShareChoice;
  /** how much of the window's height the picture may not have, a CSS length */
  around: string;
}

export function ShareSection({ studio, first, around }: ShareSectionProps) {
  const [asked, setAsked] = useState(first);
  const [choice, setChoice] = useState(first);
  const [status, setStatus] = useState('');
  if (asked !== first) {
    setAsked(first);
    setChoice(first);
    setStatus('');
  }

  const { data, slides } = studio;
  const { ref, near } = useNear();
  const [pictures, setPictures] = useState<Record<string, Picture>>({});
  const chosen = choiceId(choice);

  const choices = useMemo(() => {
    const all: ShareChoice[] = [...sharedSlides(slides).map((s): ShareChoice => ({ card: 'slide', key: s.key })), { card: 'summary' }];
    // an offense without a slide of its own, from See everything
    if (first.card === 'offense') all.push(first);
    return all;
  }, [slides, first]);

  useEffect(() => {
    if (!near) return;
    let left = false;
    const show = async (c: ShareChoice) => {
      const picture = await studio.picture(c);
      if (!left) setPictures((p) => (p[choiceId(c)] === picture ? p : { ...p, [choiceId(c)]: picture }));
    };
    void (async () => {
      await show(choice);
      for (const c of choices) {
        if (left) return;
        await show(c);
      }
    })();
    return () => {
      left = true;
    };
  }, [near, studio, choice, choices]);

  // The row scrolls by itself: scrollIntoView would move the slide too.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current;
    const thumb = el?.querySelector<HTMLElement>(`[data-choice="${chosen}"]`);
    if (el && thumb) el.scrollTo({ left: thumb.offsetLeft - (el.clientWidth - thumb.offsetWidth) / 2 });
  }, [chosen, choices]);

  const pick = (next: ShareChoice) => {
    setChoice(next);
    setStatus('');
  };

  const picture = pictures[chosen];
  const name = choiceName(choice, slides, data);

  const download = () => {
    if (!picture) return;
    const a = document.createElement('a');
    a.href = picture.url;
    a.download = choiceFilename(choice, slides, data);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatus(SHARE_COPY.saved);
  };
  const copyImage = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': studio.picture(choice).then((p) => p.blob) })]);
      setStatus(SHARE_COPY.imageCopied);
    } catch {
      setStatus(SHARE_COPY.imageCopyFailed);
    }
  };
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(choiceText(choice, slides, data));
      setStatus(SHARE_COPY.copied);
    } catch {
      setStatus(SHARE_COPY.copyFailed);
    }
  };

  /** The colour a picture will have, until it is there. */
  const paper = (c: ShareChoice): CSSProperties => {
    const slide = c.card === 'slide' && slides.find((s) => s.key === c.key);
    return { backgroundColor: slide ? themeVars(slide.theme)['--bg'] : cardTheme(data).bg };
  };

  return (
    <div ref={ref} data-no-advance className="flex flex-col items-center">
      {/* one box for every shape of picture, so choosing another moves nothing */}
      <div className="relative aspect-[8/5] w-full" style={{ maxWidth: `calc(max(100dvh - ${around}, 12rem) * 1.6)` }}>
        {picture ? (
          <img
            key={chosen}
            src={picture.url}
            alt={`${name}, as an image`}
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-xl shadow-2xl shadow-black/60 ring-1 ring-line sm:rounded-2xl"
          />
        ) : (
          <div role="status" className="absolute inset-0 rounded-xl ring-1 ring-line sm:rounded-2xl" style={paper(choice)}>
            <span className="sr-only">Making the image</span>
          </div>
        )}
      </div>

      <div ref={row} data-no-swipe className="relative mt-2 max-w-full overflow-x-auto overscroll-x-contain sm:mt-3">
        <div role="radiogroup" aria-label="What to share" className="flex w-max gap-2 p-1.5">
          {choices.map((c) => {
            const id = choiceId(c);
            const label = choiceName(c, slides, data);
            return (
              <label key={id} data-choice={id} title={label} className="relative block cursor-pointer">
                <input
                  type="radio"
                  name="share-choice"
                  checked={id === chosen}
                  onChange={() => pick(c)}
                  aria-label={label}
                  className="peer absolute inset-0 cursor-pointer appearance-none focus:outline-none"
                />
                <span
                  style={paper(c)}
                  className="pointer-events-none flex h-[2.8125rem] w-[4.5rem] items-center justify-center overflow-hidden rounded-md opacity-60 ring-1 ring-line transition-opacity peer-checked:opacity-100 peer-checked:ring-[3px] peer-checked:ring-fg peer-hover:opacity-100 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-accent"
                >
                  {pictures[id] && <img src={pictures[id].thumb} alt="" className="max-h-full max-w-full" />}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:mt-3 sm:gap-3">
        <button type="button" onClick={download} className={`${PRIMARY} ${COMPACT}`}>
          {SHARE_COPY.download}
        </button>
        {canCopyImage() && (
          <button type="button" onClick={copyImage} className={`${SECONDARY} ${COMPACT}`}>
            {SHARE_COPY.copyImage}
          </button>
        )}
        <button type="button" onClick={copyText} className={`${SECONDARY} ${COMPACT}`}>
          {SHARE_COPY.copyText}
        </button>
      </div>
      {/* always one line tall, so a message never moves anything */}
      <p className="mt-2 h-5 text-center text-sm font-semibold leading-5 text-muted" role="status" aria-live="polite">
        {status || (picture?.standIn ? SHARE_COPY.standIn : '')}
      </p>
    </div>
  );
}
