/**
 * Ordered receipts, worst first. `visible` shows only the first N; the rest animate in
 * when it grows. The <ol> stays mounted so aria-controls always resolves.
 */

import { AnimatePresence, motion } from 'motion/react';
import type { Receipt } from '../../api/types';
import { ReceiptItem } from './ReceiptItem';

export interface ReceiptListProps {
  receipts: Receipt[];
  id?: string;
  /** default: all */
  visible?: number;
}

export function ReceiptList({ receipts, id, visible }: ReceiptListProps) {
  const limit = Math.min(visible ?? receipts.length, receipts.length);
  const always = visible === undefined ? receipts : receipts.slice(0, 1);
  const extra = visible === undefined ? [] : receipts.slice(1, limit);
  return (
    <ol id={id} className="space-y-3">
      {always.map((r, i) => (
        <li key={i}>
          <ReceiptItem receipt={r} />
        </li>
      ))}
      <AnimatePresence initial={false}>
        {extra.map((r, j) => (
          <motion.li
            key={j + 1}
            className="!mt-0 overflow-hidden"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: { duration: 0.25, delay: j * 0.04 } }}
            exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
          >
            <div className="pt-3">
              <ReceiptItem receipt={r} />
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}
