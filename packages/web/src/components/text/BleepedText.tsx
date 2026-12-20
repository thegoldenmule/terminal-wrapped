/**
 * Plain text with masked swears rendered as <Bleep>. Internal helper for RichText/QuoteText.
 */

import { splitBleeps } from '../../lib/bleep';
import { Bleep } from './Bleep';

export function BleepedText({ text, tone = 'dark' }: { text: string; tone?: 'dark' | 'light' }) {
  const parts = splitBleeps(text);
  return (
    <>
      {parts.map((p, i) => (p.bleep ? <Bleep key={i} word={p.text} tone={tone} /> : <span key={i}>{p.text}</span>))}
    </>
  );
}
