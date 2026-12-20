/**
 * Renders `**bold**` copy as React nodes (no HTML injection) with masked swears bleeped.
 */

import { parseBold } from '../../lib/parseBold';
import { BleepedText } from './BleepedText';

export interface RichTextProps {
  text: string;
  /** default 'font-black' (inherits the text colour) */
  boldClassName?: string;
  className?: string;
  /** default 'span' */
  as?: 'p' | 'span';
}

export function RichText({ text, boldClassName = 'font-black', className, as = 'span' }: RichTextProps) {
  const Tag = as;
  const segments = parseBold(text);
  return (
    <Tag className={className}>
      {segments.map((seg, i) =>
        seg.bold ? (
          <strong key={i} className={boldClassName}>
            <BleepedText text={seg.text} />
          </strong>
        ) : (
          <BleepedText key={i} text={seg.text} />
        ),
      )}
    </Tag>
  );
}
