/**
 * The user's own words: “quoted”, monospace, masked swears bleeped. Always a text node.
 */

import { BleepedText } from './BleepedText';

export function QuoteText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={`font-mono ${className}`}>
      {'\u201C'}
      <BleepedText text={text} />
      {'\u201D'}
    </span>
  );
}
