/**
 * #share: pick a card, preview it on the export canvas, download or copy it.
 *
 * One canvas is both the preview and the export (2× scale), so the PNG cannot drift from what is shown.
 * Every word on a card comes from toShareData; the handle and quote opt-ins start off on every load
 * and are never stored.
 */

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { resolveCard, shareFilename, shareText, toShareData, type ShareCharge } from './data.ts';
import { cardSize, cardTheme, layoutCard } from './layout.ts';
import { SHARE_COPY } from './copy.ts';
import { quoteOptions } from './quotes.ts';
import { canvasMeasure, canvasToBlob, renderCard } from './render.ts';
import type { ShareSectionProps, ShareSelection } from './types';

/** `aria` stays plain (sarcastic-deck §1: accessibility text is the one exception to the voice). */
const CARD_CHOICES: { card: ShareSelection['card']; label: string; hint: string; size: string; aria: string }[] = [
  { card: 'summary', label: 'The highlights', hint: 'for your feed', size: '1200×630', aria: 'Summary card, for posts' },
  { card: 'story', label: 'The full story', hint: 'gone in 24 hours', size: '1080×1920', aria: 'Story card, for stories' },
  { card: 'offense', label: 'Just the one', hint: 'pick a favourite', size: '1080×1080', aria: 'One offense card, square' },
];

/** How long "Copy the humblebrag" reads "Copied. No take-backs." */
const COPIED_MS = 2500;

/** Preview width: never wider than its column, never taller than 70% of the screen. */
const PREVIEW_MAX_HEIGHT = '70dvh';

const BUTTON =
  'rounded-full px-5 py-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f19] disabled:opacity-50';
const PRIMARY = `${BUTTON} bg-white text-[#0b0f19] hover:bg-slate-200`;
const SECONDARY = `${BUTTON} border border-slate-600 bg-transparent text-white hover:border-slate-300`;
const LEGEND = 'mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-300';

function offenseLabel(c: ShareCharge): string {
  return `#${c.rank} ${c.title} (${c.sample ? `${c.stat}*` : c.stat})`;
}

function canCopyImage(): boolean {
  return typeof window !== 'undefined' && typeof window.ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
}

export function ShareSection({ github, testimony, hiddenSightings, selection, onSelect }: ShareSectionProps) {
  const [withHandle, setWithHandle] = useState(false);
  const [withQuote, setWithQuote] = useState(false);
  const [quoteKey, setQuoteKey] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [fallback, setFallback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyImageSupported] = useState(canCopyImage);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ids = useId();

  // A login that is not the viewer's is never offered: no other person's login on a card.
  const handleAllowed = github.meta.isViewer;
  const options = useMemo(() => quoteOptions(github, testimony, hiddenSightings), [github, testimony, hiddenSightings]);
  const chosen = withQuote ? (options.find((o) => o.key === quoteKey) ?? options[0]) : undefined;

  const data = useMemo(
    () =>
      toShareData(github, {
        handle: withHandle && handleAllowed ? github.meta.login : undefined,
        quote: chosen?.text,
      }),
    [github, withHandle, handleAllowed, chosen?.text],
  );
  const card = resolveCard(selection, data);
  const theme = cardTheme(data);
  const text = shareText(card, data);
  const size = cardSize(card, data);
  const hasCharges = data.charges.length > 0;
  const chargeId = card.card === 'offense' ? card.chargeId : undefined;

  // "Copied." only describes the text that was copied: any change, or a moment, resets it
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [copied]);
  useEffect(() => setCopied(false), [text]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    renderCard(canvas, size, layoutCard(card, data, canvasMeasure(ctx)));
    // card is derived from selection + data; its fields are the real dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, card.card, chargeId, size.w, size.h]);

  const choose = (next: ShareSelection['card']) => {
    if (next === 'offense') onSelect({ card: 'offense', chargeId: chargeId ?? data.charges[0].id });
    else onSelect({ card: next });
    setFallback(null);
  };

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await canvasToBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = shareFilename(card, data);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus(SHARE_COPY.saved(a.download));
    } catch {
      setStatus(SHARE_COPY.saveFailed);
    }
  };

  const copyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      // Safari needs the ClipboardItem created synchronously, holding a promise of the blob.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasToBlob(canvas) })]);
      setStatus(SHARE_COPY.imageCopied);
    } catch {
      setStatus(SHARE_COPY.imageCopyFailed);
    }
  };

  const copyText = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setFallback(null);
      setCopied(true);
      setStatus(SHARE_COPY.copiedStatus);
    } catch {
      setFallback(text);
      setCopied(false);
      setStatus(SHARE_COPY.noClipboard);
    }
  };

  const headingId = `${ids}-heading`;
  return (
    <section aria-labelledby={headingId} className="w-full rounded-3xl bg-[#0b0f19] p-5 text-white shadow-2xl shadow-black/40 sm:p-8">
      <header className="mb-6">
        <h2 id={headingId} className="text-3xl font-black tracking-tight sm:text-4xl">
          {SHARE_COPY.heading}
        </h2>
        <p className="mt-2 max-w-2xl text-base text-slate-300">{SHARE_COPY.intro}</p>
      </header>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="flex w-full min-w-0 flex-col gap-6 lg:max-w-xs">
          <fieldset>
            <legend className={LEGEND}>{SHARE_COPY.cardLegend}</legend>
            <div className="flex flex-wrap gap-2">
              {CARD_CHOICES.filter((c) => c.card !== 'offense' || hasCharges).map((c) => {
                const active = card.card === c.card;
                return (
                  <label
                    key={c.card}
                    className={`cursor-pointer rounded-2xl border-2 px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-white ${
                      active ? 'border-white bg-white text-[#0b0f19]' : 'border-slate-700 text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`${ids}-card`}
                      value={c.card}
                      checked={active}
                      onChange={() => choose(c.card)}
                      aria-label={`${c.aria}, ${c.size}`}
                      className="sr-only"
                    />
                    <span className="block font-bold">{c.label}</span>
                    <span className={`block text-xs ${active ? 'text-slate-700' : 'text-slate-400'}`}>
                      {c.hint} · {c.size}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {card.card === 'offense' && (
            <label className="flex flex-col gap-2 text-sm text-slate-200">
              <span className={LEGEND.replace('mb-2 ', '')}>{SHARE_COPY.offenseLegend}</span>
              <select
                value={card.chargeId}
                onChange={(e) => onSelect({ card: 'offense', chargeId: e.target.value as typeof card.chargeId })}
                className="w-full min-w-0 rounded-xl border border-slate-600 bg-[#0b0f19] px-3 py-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {data.charges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {offenseLabel(c)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(handleAllowed || options.length > 0) && (
            <fieldset className="flex flex-col gap-3">
              <legend className={LEGEND}>{SHARE_COPY.addLegend}</legend>
              {handleAllowed && (
                <label className="flex items-center gap-3 text-sm text-slate-100">
                  <input
                    type="checkbox"
                    checked={withHandle}
                    onChange={(e) => setWithHandle(e.target.checked)}
                    className="h-4 w-4 accent-white"
                  />
                  {SHARE_COPY.handle}
                </label>
              )}
              {options.length > 0 && (
                <label className="flex items-center gap-3 text-sm text-slate-100">
                  <input
                    type="checkbox"
                    checked={withQuote}
                    onChange={(e) => setWithQuote(e.target.checked)}
                    aria-controls={`${ids}-quotes`}
                    className="h-4 w-4 accent-white"
                  />
                  {SHARE_COPY.quote}
                </label>
              )}
              {withQuote && options.length > 0 && (
                <div id={`${ids}-quotes`} role="radiogroup" aria-label="Quote to add" className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
                  {options.map((o) => (
                    <label
                      key={o.key}
                      className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${
                        chosen?.key === o.key ? 'border-white bg-white/10' : 'border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${ids}-quote`}
                        checked={chosen?.key === o.key}
                        onChange={() => setQuoteKey(o.key)}
                        className="mt-1 h-4 w-4 shrink-0 accent-white"
                      />
                      <span className="min-w-0">
                        <span className="block break-words text-white">“{o.text}”</span>
                        {o.note && <span className="mt-1 block text-xs text-slate-400">{o.note}</span>}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={download} className={PRIMARY}>
              {SHARE_COPY.download}
            </button>
            {copyImageSupported && (
              <button type="button" onClick={copyImage} className={SECONDARY}>
                {SHARE_COPY.copyImage}
              </button>
            )}
            <button type="button" onClick={copyText} className={SECONDARY}>
              {copied ? SHARE_COPY.copied : SHARE_COPY.copyText}
            </button>
          </div>
          <p className="min-h-[1.25rem] text-sm text-slate-300" role="status" aria-live="polite">
            {status}
          </p>
          {fallback != null && (
            <label className="text-sm text-slate-300">
              {SHARE_COPY.copyByHand}
              <textarea
                readOnly
                autoFocus
                rows={fallback.split('\n').length}
                value={fallback}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-2 block w-full resize-none rounded-xl border border-slate-600 bg-[#0b0f19] p-3 font-mono text-xs text-slate-100"
              />
            </label>
          )}
        </div>

        {/* on narrow screens the card itself comes first; controls follow (DOM order unchanged) */}
        <div className="order-first flex min-w-0 flex-1 justify-center lg:order-none">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={text}
            className="block h-auto w-full rounded-2xl shadow-2xl shadow-black/60"
            style={{
              aspectRatio: `${size.w} / ${size.h}`,
              maxWidth: `calc(${PREVIEW_MAX_HEIGHT} * ${size.w} / ${size.h})`,
              backgroundColor: theme.bg,
            }}
          />
        </div>
      </div>
    </section>
  );
}
