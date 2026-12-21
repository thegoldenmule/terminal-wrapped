/**
 * Pictures of slides. The studio keeps one hidden frame with this same page in it (stage.ts), has it
 * show one slide at a time, and paints what comes back on a canvas. Nothing leaves the machine: the
 * frame is this page and the pictures are made here.
 *
 * The frame is only made when the first picture is asked for. It gets `publicOnly` stats, so nothing
 * from a private repo can be in a picture. When a browser won't paint a slide (an error, a locked
 * canvas, a blank picture) the choice's drawn card stands in for it, and the picture says so.
 */

import type { GitHubShameId, GitHubStats, Testimony } from '../api/types';
import { publicOnly } from '../lib/imageStats';
import { buildSlides, type Slide } from '../lib/slides';
import { toShareData, type ShareData } from './data.ts';
import { cardSize, layoutCard } from './layout.ts';
import { canvasMeasure, canvasToBlob, renderCard } from './render.ts';
import { choiceId, ledBy } from './screens.ts';
import type { StageWindow } from './stage';
import type { ShareChoice, ShareSelection } from './types';

/** A laptop's window, twice as sharp: 2560×1600. */
const STAGE = { width: 1280, height: 800, scale: 2 };
const THUMB_WIDTH = 240;
const PATIENCE_MS = 10_000;

export interface Picture {
  blob: Blob;
  /** object URLs, for as long as the page lives */
  url: string;
  thumb: string;
  /** the slide wouldn't paint: this is a drawn card */
  standIn: boolean;
}

export interface Studio {
  data: ShareData;
  /** the user's deck, as in the slideshow */
  slides: Slide[];
  picture(choice: ShareChoice): Promise<Picture>;
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<never>((_, no) => window.setTimeout(() => no(new Error('took too long')), ms))]);
}

function openFrame(): Promise<StageWindow> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.dataset.slideStage = '';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.inert = true;
    // on screen but unseen: out of view, Firefox and Safari would run it at a frame a second
    Object.assign(frame.style, {
      position: 'fixed', left: '0', top: '0', zIndex: '-1', opacity: '0', pointerEvents: 'none', border: '0',
      width: `${STAGE.width}px`, height: `${STAGE.height}px`,
    });
    frame.onload = () => {
      const win = frame.contentWindow as StageWindow | null;
      if (win?.photograph) resolve(win);
      else reject(new Error('the stage did not open'));
    };
    frame.src = `${window.location.pathname}?stage`;
    document.body.append(frame);
  });
}

/** Frames stop in a hidden tab, and a slide that hasn't settled makes a bad picture. */
function tabVisible(): Promise<void> {
  if (!document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const onChange = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', onChange);
      resolve();
    };
    document.addEventListener('visibilitychange', onChange);
  });
}

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  return [canvas, ctx];
}

const WIDTH = STAGE.width * STAGE.scale;
const HEIGHT = STAGE.height * STAGE.scale;

/**
 * Two ways to get an SVG onto a canvas. Drawn directly, Safari puts blurred shadows in the wrong
 * place; through a bitmap it gets them right, but then Chrome locks the canvas.
 */
const WAYS: ((img: HTMLImageElement) => Promise<CanvasImageSource>)[] = [
  (img) => createImageBitmap(img, { resizeWidth: WIDTH, resizeHeight: HEIGHT, resizeQuality: 'high' }),
  async (img) => img,
];
/** the first way that worked here */
let way = 0;

async function paint(svg: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  // a data URL: a blob one locks the canvas in some browsers
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  for (;;) {
    try {
      const [canvas, ctx] = canvasOf(WIDTH, HEIGHT);
      ctx.drawImage(await WAYS[way](img), 0, 0, WIDTH, HEIGHT);
      // every slide fills its frame, so an empty corner is an empty picture; a locked canvas throws here
      if (ctx.getImageData(1, 1, 1, 1).data[3] !== 255) throw new Error('the picture came out blank');
      return canvas;
    } catch (error) {
      if (way === WAYS.length - 1) throw error;
      way++;
    }
  }
}

function drawCard(card: ShareSelection, data: ShareData): HTMLCanvasElement {
  const { w, h } = cardSize(card, data);
  const [canvas, ctx] = canvasOf(w, h);
  renderCard(canvas, { w, h }, layoutCard(card, data, canvasMeasure(ctx)));
  return canvas;
}

async function develop(canvas: HTMLCanvasElement, standIn: boolean): Promise<Picture> {
  const [small, ctx] = canvasOf(THUMB_WIDTH, Math.round((THUMB_WIDTH * canvas.height) / canvas.width));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const [blob, thumb] = await Promise.all([canvasToBlob(canvas), canvasToBlob(small)]);
  return { blob, url: URL.createObjectURL(blob), thumb: URL.createObjectURL(thumb), standIn };
}

export function openStudio(github: GitHubStats, testimony: Testimony | undefined): Studio {
  const data = toShareData(github);
  const shown = publicOnly(github);
  const staged = buildSlides({ github: shown, testimony });
  const foot = `GitHub Wrapped ${data.label}${data.handle ? ` · ${data.handle}` : ''}`;
  const pictures = new Map<string, Promise<Picture>>();
  let frame: Promise<StageWindow> | null = null;
  /** the stage shows one slide at a time */
  let queue: Promise<unknown> = Promise.resolve();

  const photograph = async (slide: Slide, index: number): Promise<HTMLCanvasElement> => {
    await tabVisible();
    frame ??= openFrame();
    const stage = await within(frame, PATIENCE_MS);
    return paint(await within(stage.photograph!({ slide, index, github: shown, testimony, foot }), PATIENCE_MS));
  };

  const take = async (choice: ShareChoice): Promise<Picture> => {
    if (choice.card !== 'slide') return develop(drawCard(choice, data), false);
    const index = staged.findIndex((s) => s.key === choice.key);
    const slide = staged[index];
    try {
      return await develop(await photograph(slide, index), false);
    } catch (error) {
      console.warn(`[github-wrapped] no picture of "${choice.key}", so its card instead:`, error);
      const chargeId: GitHubShameId | null = slide && ledBy(slide);
      return develop(drawCard(chargeId ? { card: 'offense', chargeId } : { card: 'summary' }, data), true);
    }
  };

  return {
    data,
    slides: buildSlides({ github, testimony }),
    picture(choice) {
      const id = choiceId(choice);
      let picture = pictures.get(id);
      if (!picture) {
        picture = queue.then(() => take(choice));
        queue = picture.catch(() => {});
        pictures.set(id, picture);
      }
      return picture;
    },
  };
}
