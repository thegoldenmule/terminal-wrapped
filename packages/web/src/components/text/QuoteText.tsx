/**
 * The user's own words: “quoted”, monospace, masked swears bleeped. Always a text node.
 */

import { BleepedText } from './BleepedText';

export interface QuoteTextProps {
  text: string;
  className?: string;
  /** light = on sticky notes */
  tone?: 'dark' | 'light';
}

export function QuoteText({ text, className = '', tone = 'dark' }: QuoteTextProps) {
  return (
    <span className={`font-mono ${className}`}>
      {'\u201C'}
      <BleepedText text={text} tone={tone} />
      {'\u201D'}
    </span>
  );
}
