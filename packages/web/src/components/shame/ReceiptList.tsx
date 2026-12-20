/**
 * Ordered list of receipts with exhibit letters.
 * Optional `visible`: items past that index animate in/out (used by ShameCard's toggle);
 * the <ol> itself stays mounted so aria-controls always resolves.
 */

import { AnimatePresence, motion } from 'motion/react';
import type { Receipt, SourceId } from '../../api/types';
import { EXHIBIT } from '../../lib/shame';
import { ReceiptItem } from './ReceiptItem';

export interface ReceiptListProps {
  receipts: Receipt[];
  startIndex?: number;
  id?: string;
  referenceDate: string;
  quotesWithheld: boolean;
  parentSource?: SourceId;
  /** Show only the first N; the rest animate in when N grows. Default: all. */
  visible?: number;
}

export function ReceiptList({
  receipts,
  startIndex = 0,
  id,
  referenceDate,
  quotesWithheld,
  parentSource,
  visible,
}: ReceiptListProps) {
  const limit = visible ?? receipts.length;
  return (
    <ol id={id} className="space-y-3">
      {receipts.slice(0, Math.min(limit, receipts.length)).map((r, i) =>
        i === 0 || visible === undefined ? (
          <li key={i}>
            <ReceiptItem
              receipt={r}
              exhibit={EXHIBIT[startIndex + i]}
              referenceDate={referenceDate}
              quotesWithheld={quotesWithheld}
              showSource={parentSource !== undefined && r.source !== parentSource}
            />
          </li>
        ) : null,
      )}
      {visible !== undefined && (
        <AnimatePresence initial={false}>
          {receipts.slice(1, Math.min(limit, receipts.length)).map((r, j) => {
            const i = j + 1;
            return (
              <motion.li
                key={i}
                className="!mt-0 overflow-hidden"
                initial={{ opacity: 0, height: 0, x: -8 }}
                animate={{ opacity: 1, height: 'auto', x: 0, transition: { duration: 0.25, delay: j * 0.05 } }}
                exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
              >
                <div className="pt-3">
                <ReceiptItem
                  receipt={r}
                  exhibit={EXHIBIT[startIndex + i]}
                  referenceDate={referenceDate}
                  quotesWithheld={quotesWithheld}
                  showSource={parentSource !== undefined && r.source !== parentSource}
                />
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      )}
    </ol>
  );
}
