/**
 * Pick any slide of the deck and share it as an image: the picture large, a row of thumbnails under
 * it, then the buttons. The last slide and See everything both show it, and each brings its own
 * heading.
 *
 * The preview is the file itself (studio.ts), so what is saved is what is shown. Nothing is made
 * until the section is near the screen; then the chosen picture first and the thumbnails after it,
 * one at a time.
 *
 * "LinkedIn slideshow" saves the whole deck as one PDF, and says how to post it: LinkedIn takes a
 * document only from the person's own hands. It says which slide it is on, and leaving here stops it.
 */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PRIMARY, SECONDARY } from '../components/deck/styles';
import { linkedInShareUrl } from '../lib/linkedInShare';
import { themeVars } from '../lib/palette';
import { savedWithout, SHARE_COPY, slideshowProgress } from './copy.ts';
import { slideshowFilename, slideshowText } from './data.ts';
import { cardTheme } from './layout.ts';
import { choiceFilename, choiceId, choiceName, choiceText, sharedSlides } from './screens.ts';
import type { Picture, Studio } from './studio';
import type { ShareChoice } from './types';

const COMPACT = 'max-sm:px-1 max-sm:text-[0.8125rem] max-sm:leading-tight';

function saveAs(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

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
  const [status, setStatus] = useState<ReactNode>('');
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
    saveAs(picture.url, choiceFilename(choice, slides, data));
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

  /** the slideshow being made: which page it is on */
  const [progress, setProgress] = useState<{ page: number; of: number } | null>(null);
  const making = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      making.current?.abort();
      making.current = null;
    },
    [studio],
  );
  const saveSlideshow = async () => {
    if (making.current) return;
    const mine = new AbortController();
    making.current = mine;
    setStatus('');
    let said: ReactNode;
    try {
      const { pdf, pages, missing } = await studio.slideshow((page, of) => setProgress({ page, of }), mine.signal);
      const url = URL.createObjectURL(pdf);
      saveAs(url, slideshowFilename(data));
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      said = (
        <>
          {missing > 0 ? savedWithout(missing) : SHARE_COPY.slideshowSaved} {SHARE_COPY.slideshowNext}{' '}
          <a
            href={linkedInShareUrl(slideshowText(data, pages))}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${SHARE_COPY.openLinkedIn} (opens in new tab)`}
            className="focus-ring whitespace-nowrap rounded-sm text-fg underline underline-offset-4"
          >
            {SHARE_COPY.openLinkedIn} <span aria-hidden="true">→</span>
          </a>
        </>
      );
    } catch (error) {
      if (mine.signal.aborted) return;
      console.warn('[github-wrapped] no slideshow:', error);
      said = SHARE_COPY.slideshowFailed;
    }
    making.current = null;
    setProgress(null);
    setStatus(said);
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

      {/* two files, then two copies: two rows of two on a phone */}
      <div className="mt-2 grid w-full max-w-sm grid-cols-2 gap-2 sm:mt-3 sm:flex sm:w-auto sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-3">
        <button type="button" onClick={download} className={`${PRIMARY} ${COMPACT}`}>
          {SHARE_COPY.download}
        </button>
        <button type="button" onClick={saveSlideshow} aria-disabled={!!progress} className={`${SECONDARY} ${COMPACT} ${progress ? 'cursor-progress' : ''}`}>
          {/* its own words hold its width, so the count moves nothing */}
          <span className="grid justify-items-center tabular-nums [&>*]:[grid-area:1/1]">
            <span className={progress ? 'invisible' : ''}>{SHARE_COPY.slideshow}</span>
            {progress && <span>{slideshowProgress(progress.page, progress.of)}</span>}
          </span>
        </button>
        {canCopyImage() && (
          <button type="button" onClick={copyImage} className={`${SECONDARY} ${COMPACT}`}>
            {SHARE_COPY.copyImage}
          </button>
        )}
        <button type="button" onClick={copyText} className={`${SECONDARY} ${COMPACT} max-sm:last:odd:col-span-2`}>
          {SHARE_COPY.copyText}
        </button>
      </div>
      {/* always as tall as its longest message, so none moves anything */}
      <p className="mt-2 min-h-10 text-balance text-center text-sm font-semibold leading-5 text-muted lg:min-h-5" role="status" aria-live="polite">
        {status || (picture?.standIn ? SHARE_COPY.standIn : '')}
      </p>
    </div>
  );
}
