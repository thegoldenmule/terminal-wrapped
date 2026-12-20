/**
 * Rubber stamp that slams onto a card once it enters the viewport. Decorative (aria-hidden).
 * Reduced motion → rendered in its final resting state.
 */

import { motion, useReducedMotion } from 'motion/react';

export interface ShameStampProps {
  text: string;
  /** positioning, e.g. 'absolute right-4 top-4' */
  className?: string;
  /** default 'text-shame-3 border-shame-3' */
  colorClass?: string;
}

const BASE =
  'pointer-events-none select-none inline-block whitespace-nowrap px-3 py-1 text-sm font-black uppercase tracking-[0.2em] border-4 border-double rounded-md';

export function ShameStamp({ text, className = '', colorClass = 'text-shame-3 border-shame-3' }: ShameStampProps) {
  const reduce = useReducedMotion();
  const classes = `${BASE} ${colorClass} ${className}`;
  if (reduce) {
    return (
      <span aria-hidden="true" className={classes} style={{ transform: 'rotate(-12deg)', opacity: 0.9 }}>
        {text}
      </span>
    );
  }
  return (
    <motion.span
      aria-hidden="true"
      className={classes}
      initial={{ scale: 2.4, rotate: -24, opacity: 0 }}
      whileInView={{ scale: 1, rotate: -12, opacity: 0.9 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ type: 'spring', stiffness: 500, damping: 22, delay: 0.3 }}
    >
      {text}
    </motion.span>
  );
}
