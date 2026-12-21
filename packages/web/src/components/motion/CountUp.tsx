/**
 * Number that counts up from 0 when scrolled into view (once).
 * Reduced motion → final value rendered statically. Screen readers get the final value only.
 */

import { animate, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { formatNumber } from '../../lib/format';

export interface CountUpProps {
  value: number;
  /** default formatNumber */
  format?: (n: number) => string;
  /** seconds, default 1.2 */
  duration?: number;
  /** seconds */
  delay?: number;
  className?: string;
}

export function CountUp({ value, format = formatNumber, duration = 1.2, delay = 0, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [animated, setAnimated] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!inView || reduce) return;
    const integer = Number.isInteger(value);
    const controls = animate(0, value, {
      duration,
      delay,
      ease: 'easeOut',
      onUpdate: (v) => setAnimated(integer ? Math.round(v) : v),
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [inView, reduce, value, duration, delay]);

  const shown = reduce || done ? value : animated;
  return (
    <span className={className}>
      <span ref={ref} aria-hidden="true">
        {format(shown)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

const NUMERIC_PREFIX = /^(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/;

/**
 * Counts up the numeric prefix of a headline ("1,240 lines in 47s"), keeping its decimal
 * places and grouping, and appends the rest verbatim. No numeric prefix → static text.
 */
export function CountUpText({ text, className, delay }: { text: string; className?: string; delay?: number }) {
  const m = NUMERIC_PREFIX.exec(text);
  if (!m) return <span className={className}>{text}</span>;
  const numStr = m[1];
  const rest = m[2];
  const grouping = numStr.includes(',');
  const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
  const value = Number(numStr.replace(/,/g, ''));
  if (!Number.isFinite(value)) return <span className={className}>{text}</span>;
  const format = (n: number) =>
    n.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: grouping,
    });
  return (
    <span className={className}>
      <CountUp value={value} format={format} delay={delay} />
      {rest}
    </span>
  );
}
