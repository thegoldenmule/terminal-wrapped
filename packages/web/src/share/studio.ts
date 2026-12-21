/**
 * Pictures of slides. The studio keeps one hidden frame with this same page in it (stage.ts), has it
 * show one slide at a time, and paints what comes back on a canvas. Nothing leaves the machine: the
 * frame is this page and the pictures are made here.
 *
 * The frame is only made when the first picture is asked for. It gets `publicOnly` stats, so nothing
 * from a private repo can be in a picture. When a browser won't paint a slide (an error, a locked
 * canvas, a blank picture) the choice's drawn card stands in for it, and the picture says so.
 *
 * The slideshow is every slide once more, on a second frame the shape of a LinkedIn page, put into
 * one PDF (pdf.ts). A slide that won't paint is left out of it, and the slideshow says so.
 */

import type { GitHubShameId, GitHubStats, Testimony } from '../api/types';
import { publicOnly } from '../lib/imageStats';
import { buildSlides, type Slide } from '../lib/slides';
import { toShareData, type ShareData } from './data.ts';
import { cardSize, layoutCard } from './layout.ts';
import { writePdf, type PdfPage } from './pdf.ts';
import { canvasMeasure, canvasToBlob, renderCard } from './render.ts';
import { choiceId, ledBy, slideshowSlides } from './screens.ts';
import type { StageWindow } from './stage';
import type { ShareChoice, ShareSelection } from './types';

/** A window to show a slide in, in CSS px, and how much sharper its picture is. */
interface Shape {
  /** what the stage is told it is for */
  stage: 'image' | 'page';
  width: number;
  height: number;
  scale: number;
}
/** A laptop's window, twice as sharp: 2560×1600. */
const IMAGE: Shape = { stage: 'image', width: 1280, height: 800, scale: 2 };
/**
 * A LinkedIn page: 4:5, which fills a phone's feed. The window is about a phone's width too, or the
 * text would be too small to read there. 2160×2700.
 */
const PAGE: Shape = { stage: 'page', width: 480, height: 600, scale: 4.5 };
const JPEG_QUALITY = 0.9;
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

export interface Slideshow {
  pdf: Blob;
  pages: number;
  /** how many slides wouldn't paint and are not in it */
  missing: number;
}

export interface Studio {
  data: ShareData;
  /** the user's deck, as in the slideshow */
  slides: Slide[];
  picture(choice: ShareChoice): Promise<Picture>;
  /** Every slide but Share as one PDF. `onPage` hears which page is being made; aborting rejects. */
  slideshow(onPage: (page: number, of: number) => void, signal: AbortSignal): Promise<Slideshow>;
}

/** Only time in a visible tab counts: a hidden one stands still, and that isn't the slide's fault. */
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => reject(new Error('took too long')), ms);
    };
    document.addEventListener('visibilitychange', wait);
    wait();
    void work.then(resolve, reject).finally(() => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wait);
    });
  });
}

function openFrame({ stage, width, height }: Shape): Promise<StageWindow> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.dataset.slideStage = stage;
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.inert = true;
    // on screen but unseen: out of view, Firefox and Safari would run it at a frame a second
    Object.assign(frame.style, {
      position: 'fixed', left: '0', top: '0', zIndex: '-1', opacity: '0', pointerEvents: 'none', border: '0',
      width: `${width}px`, height: `${height}px`,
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

/**
 * Two ways to get an SVG onto a canvas. Drawn directly, Safari puts blurred shadows in the wrong
 * place; through a bitmap it gets them right, but then Chrome locks the canvas.
 */
const WAYS: ((img: HTMLImageElement, width: number, height: number) => Promise<CanvasImageSource>)[] = [
  (img, resizeWidth, resizeHeight) => createImageBitmap(img, { resizeWidth, resizeHeight, resizeQuality: 'high' }),
  async (img) => img,
];
/** the first way that worked here */
let way = 0;

async function paint(svg: string, shape: Shape): Promise<HTMLCanvasElement> {
  const width = shape.width * shape.scale;
  const height = shape.height * shape.scale;
  const img = new Image();
  // a data URL: a blob one locks the canvas in some browsers
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  for (;;) {
    try {
      const [canvas, ctx] = canvasOf(width, height);
      ctx.drawImage(await WAYS[way](img, width, height), 0, 0, width, height);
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

async function toPage(canvas: HTMLCanvasElement): Promise<PdfPage> {
  const blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
  if (blob.type !== 'image/jpeg') throw new Error('no JPEG here');
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

export function openStudio(github: GitHubStats, testimony: Testimony | undefined): Studio {
  const data = toShareData(github);
  const shown = publicOnly(github);
  const staged = buildSlides({ github: shown, testimony });
  const foot = `GitHub Wrapped ${data.label}${data.handle ? ` · ${data.handle}` : ''}`;
  const pictures = new Map<string, Promise<Picture>>();
  const frames = new Map<Shape, Promise<StageWindow>>();
  /** one picture at a time */
  let queue: Promise<unknown> = Promise.resolve();
  const queued = <T,>(work: () => Promise<T>): Promise<T> => {
    const done = queue.then(work);
    queue = done.catch(() => {});
    return done;
  };

  const photograph = async (slide: Slide, shape: Shape): Promise<HTMLCanvasElement> => {
    await tabVisible();
    if (!frames.has(shape)) frames.set(shape, openFrame(shape));
    const stage = await within(frames.get(shape)!, PATIENCE_MS);
    const job = { slide, index: staged.indexOf(slide), github: shown, testimony, foot };
    return paint(await within(stage.photograph!(job), PATIENCE_MS), shape);
  };

  const take = async (choice: ShareChoice): Promise<Picture> => {
    if (choice.card !== 'slide') return develop(drawCard(choice, data), false);
    const slide = staged.find((s) => s.key === choice.key)!;
    try {
      return await develop(await photograph(slide, IMAGE), false);
    } catch (error) {
      console.warn(`[github-wrapped] no picture of "${choice.key}", so its card instead:`, error);
      const chargeId: GitHubShameId | null = ledBy(slide);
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
        picture = queued(() => take(choice));
        pictures.set(id, picture);
      }
      return picture;
    },
    async slideshow(onPage, signal) {
      const shots = slideshowSlides(staged);
      const pages: PdfPage[] = [];
      for (const [i, slide] of shots.entries()) {
        onPage(i + 1, shots.length);
        try {
          // a turn in the queue for each page, so a picture asked for meanwhile doesn't wait for them all
          const page = await queued(async () => {
            signal.throwIfAborted();
            return toPage(await photograph(slide, PAGE));
          });
          pages.push(page);
        } catch (error) {
          signal.throwIfAborted();
          console.warn(`[github-wrapped] no page of "${slide.key}", so it is not in the slideshow:`, error);
        }
      }
      if (pages.length === 0) throw new Error('no slide would paint');
      const file = writePdf(pages, { title: `GitHub Wrapped ${data.label}`, author: data.handle });
      return { pdf: new Blob([file], { type: 'application/pdf' }), pages: pages.length, missing: shots.length - pages.length };
    },
  };
}
