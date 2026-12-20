/**
 * Black-marker bar over an already-masked swear. Reveals the masked form on hover.
 */

export interface BleepProps {
  word: string;
  /** light = on sticky notes (dark bar) */
  tone?: 'dark' | 'light';
}

const TONE: Record<'dark' | 'light', string> = {
  dark: 'bg-slate-100 hover:bg-shame-3/25 hover:text-shame-1',
  light: 'bg-slate-900 hover:bg-shame-3/25 hover:text-slate-900',
};

export function Bleep({ word, tone = 'dark' }: BleepProps) {
  return (
    <span
      className={`inline-block rounded-sm px-1 font-mono text-transparent transition-colors ${TONE[tone]}`}
    >
      <span aria-hidden="true">{word}</span>
      <span className="sr-only">(censored)</span>
    </span>
  );
}
