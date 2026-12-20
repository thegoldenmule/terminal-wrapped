/**
 * Plain text with masked swears rendered as <Bleep>. Internal helper for RichText/QuoteText.
 */

import { splitBleeps } from '../../lib/bleep';
import { Bleep } from './Bleep';

export function BleepedText({ text }: { text: string }) {
  const parts = splitBleeps(text);
  return (
    <>
      {parts.map((p, i) => (p.bleep ? <Bleep key={i} word={p.text} /> : <span key={i}>{p.text}</span>))}
    </>
  );
}
