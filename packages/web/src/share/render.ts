/**
 * Draws layout ops on a 2D canvas. The preview and the export use the same canvas, at 2× scale,
 * so the PNG is exactly what is on screen.
 */

import type { DrawOp, Font, Measure } from './layout.ts';

export const EXPORT_SCALE = 2;
export const FONT_STACK =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export function fontString(f: Font): string {
  return `${f.weight} ${f.size}px ${FONT_STACK}`;
}

/** measureText ignores the transform, so widths are in card pixels at any scale. */
export function canvasMeasure(ctx: CanvasRenderingContext2D): Measure {
  return (text, font) => {
    ctx.font = fontString(font);
    return ctx.measureText(text).width;
  };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  if (r > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function drawOps(ctx: CanvasRenderingContext2D, ops: readonly DrawOp[]): void {
  for (const op of ops) {
    if (op.kind === 'group') {
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.rotate(op.rotate);
      drawOps(ctx, op.ops);
      ctx.restore();
    } else if (op.kind === 'rect') {
      roundedRect(ctx, op.x, op.y, op.w, op.h, op.radius ?? 0);
      if (op.fill) {
        ctx.fillStyle = op.fill;
        ctx.fill();
      }
      if (op.stroke) {
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.lineWidth ?? 1;
        ctx.stroke();
      }
    } else if (op.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2);
      ctx.fillStyle = op.fill;
      ctx.fill();
    } else {
      ctx.font = fontString(op.font);
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align;
      ctx.textBaseline = 'top';
      ctx.fillText(op.text, op.x, op.y);
    }
  }
}

/** Resize the canvas to the card at `scale` and draw. */
export function renderCard(canvas: HTMLCanvasElement, size: { w: number; h: number }, ops: readonly DrawOp[], scale = EXPORT_SCALE): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (canvas.width !== size.w * scale) canvas.width = size.w * scale;
  if (canvas.height !== size.h * scale) canvas.height = size.h * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, size.w, size.h);
  drawOps(ctx, ops);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), type, quality);
  });
}
