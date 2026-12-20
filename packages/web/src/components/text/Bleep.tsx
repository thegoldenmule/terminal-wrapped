/**
 * A bar in the text colour over an already-masked swear. Reveals the masked form on hover.
 */

export function Bleep({ word }: { word: string }) {
  return (
    <span className="inline-block rounded-sm bg-fg px-1 font-mono text-transparent transition-colors hover:text-bg">
      <span aria-hidden="true">{word}</span>
      <span className="sr-only">(censored)</span>
    </span>
  );
}
