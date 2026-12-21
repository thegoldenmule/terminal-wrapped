/**
 * The share card, two buttons and a status line; no choices. The last slide and See everything both
 * show it, and each brings its own heading.
 *
 * One canvas is both the preview and the export (2× scale), so the PNG cannot drift from what is shown.
 * Every word on a card comes from toShareData.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GitHubStats } from '../api/types';
import { PRIMARY, SECONDARY } from '../components/deck/styles';
import { SHARE_COPY } from './copy.ts';
import { shareFilename, shareText, toShareData } from './data.ts';
import { cardSize, cardTheme, layoutCard } from './layout.ts';
import { canvasMeasure, canvasToBlob, renderCard } from './render.ts';
import type { ShareSelection } from './types';

/** What the last slide needs around the card: its padding, the buttons, the status and the link. */
const AROUND = '22rem';

const COMPACT = 'max-sm:px-4 max-sm:text-sm';

export function ShareSection({ github, selection }: { github: GitHubStats; selection: ShareSelection }) {
  const [status, setStatus] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const data = useMemo(() => toShareData(github), [github]);
  const text = shareText(selection, data);
  const size = cardSize(selection, data);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    renderCard(canvas, cardSize(selection, data), layoutCard(selection, data, canvasMeasure(ctx)));
  }, [data, selection]);

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await canvasToBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = shareFilename(selection, data);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus(SHARE_COPY.saved);
    } catch {
      setStatus(SHARE_COPY.saveFailed);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(SHARE_COPY.copied);
    } catch {
      setStatus(SHARE_COPY.copyFailed);
    }
  };

  return (
    <div data-no-advance className="flex flex-col items-center">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={text}
        className="block h-auto w-full rounded-2xl shadow-2xl shadow-black/60"
        style={{
          aspectRatio: `${size.w} / ${size.h}`,
          maxWidth: `calc(max(100dvh - ${AROUND}, 12rem) * ${size.w / size.h})`,
          backgroundColor: cardTheme(data).bg,
        }}
      />
      <div className="mt-6 flex flex-wrap justify-center gap-2 sm:gap-3">
        <button type="button" onClick={download} className={`${PRIMARY} ${COMPACT}`}>
          {SHARE_COPY.download}
        </button>
        <button type="button" onClick={copyText} className={`${SECONDARY} ${COMPACT}`}>
          {SHARE_COPY.copyText}
        </button>
      </div>
      {/* always one line tall, so a message never moves anything */}
      <p className="mt-3 h-5 text-center text-sm font-semibold leading-5 text-muted" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
