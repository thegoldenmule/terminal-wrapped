/**
 * A page, frozen into one self-contained SVG: its markup in a `foreignObject`, its stylesheets inline.
 * Drawn as an image it needs no network and leaves the canvas readable.
 *
 * An SVG image has no window to ask about its size, so everything that depends on one is settled here:
 * media queries are resolved, and vw/vh lengths become px. What moves is left out (@keyframes).
 */

const VIEWPORT_LENGTH = /(?<![\w.-])(-?(?:\d+\.?\d*|\.\d+))[sld]?(vw|vh|vmin|vmax)\b/g;

/** "min(5.5vw, 5.5dvh)" → "min(70.4px, 44px)" */
export function viewportToPx(css: string, w: number, h: number): string {
  const one = { vw: w / 100, vh: h / 100, vmin: Math.min(w, h) / 100, vmax: Math.max(w, h) / 100 };
  return css.replace(VIEWPORT_LENGTH, (_, n: string, unit: keyof typeof one) => `${Number((Number(n) * one[unit]).toFixed(3))}px`);
}

function flatten(rules: CSSRuleList, win: Window & typeof globalThis, px: (css: string) => string): string {
  let out = '';
  for (const rule of rules) {
    if (rule instanceof win.CSSMediaRule) {
      if (win.matchMedia(rule.conditionText).matches) out += flatten(rule.cssRules, win, px);
    } else if (rule instanceof win.CSSSupportsRule) {
      if (win.CSS.supports(rule.conditionText)) out += flatten(rule.cssRules, win, px);
    } else if (rule instanceof win.CSSStyleRule) {
      // the selector is left alone: class names like .h-[66vmin] hold lengths too
      out += `${rule.selectorText}{${px(rule.style.cssText)}}\n`;
    }
  }
  return out;
}

// XML 1.0 allows no control characters but these three, and no lone surrogates
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

export function snapshot(doc: Document): string {
  const win = doc.defaultView as Window & typeof globalThis;
  const { innerWidth: w, innerHeight: h } = win;
  const px = (css: string) => viewportToPx(css, w, h);
  const css = [...doc.styleSheets].map((sheet) => flatten(sheet.cssRules, win, px)).join('');

  // the <html> too: it carries the page's font
  const page = doc.documentElement.cloneNode(true) as HTMLElement;
  for (const el of page.querySelectorAll('head,script,style')) el.remove();
  for (const el of page.querySelectorAll('[style]')) el.setAttribute('style', px(el.getAttribute('style') ?? ''));
  const style = doc.createElement('style');
  style.textContent = css;
  page.prepend(style);

  const markup = new win.XMLSerializer().serializeToString(page).replace(NOT_XML, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${markup}</foreignObject></svg>`;
}
