/**
 * Grid of ShameCards with a "Show N more offenses" reveal.
 * If location.hash targets a hidden card (on mount or hashchange), everything is revealed;
 * the newly mounted card then expands/scrolls/flashes itself (see ShameCard).
 */

import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import type { ShameItem } from '../../api/types';
import { pluralize } from '../../lib/format';
import { shameAnchorId } from '../../lib/shame';
import { ShameCard } from './ShameCard';

export interface ShameGridProps {
  items: ShameItem[];
  referenceDate: string;
  quotesWithheld: boolean;
  showSource?: boolean;
  /** default 6 */
  initialVisible?: number;
  /** extra viz inside a given card, e.g. TemperSwears */
  childrenFor?: (item: ShameItem) => ReactNode;
}

function hiddenTargeted(items: ShameItem[], initialVisible: number): boolean {
  if (typeof window === 'undefined' || !window.location.hash) return false;
  const hash = window.location.hash;
  return items.slice(initialVisible).some((it) => `#${shameAnchorId(it)}` === hash);
}

export function ShameGrid({
  items,
  referenceDate,
  quotesWithheld,
  showSource = false,
  initialVisible = 6,
  childrenFor,
}: ShameGridProps) {
  const [showAll, setShowAll] = useState(() => hiddenTargeted(items, initialVisible));

  useEffect(() => {
    const onHash = () => {
      if (hiddenTargeted(items, initialVisible)) setShowAll(true);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [items, initialVisible]);

  if (items.length === 0) return null;

  const visible = showAll ? items : items.slice(0, initialVisible);
  const hiddenCount = items.length - visible.length;

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visible.map((item, i) => {
          const extra = childrenFor?.(item);
          return (
            <motion.div
              key={`${item.source}-${item.id}`}
              className="[&>article]:h-full"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.4, ease: 'easeOut', delay: (i % initialVisible) * 0.08 }}
            >
              <ShameCard
                item={item}
                referenceDate={referenceDate}
                quotesWithheld={quotesWithheld}
                showSource={showSource}
              >
                {extra ?? undefined}
              </ShameCard>
            </motion.div>
          );
        })}
      </div>
      {hiddenCount > 0 && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="rounded-full border border-slate-700 bg-slate-800/40 px-5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shame-3 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          >
            Show {hiddenCount} more {pluralize(hiddenCount, 'offense')}
          </button>
        </div>
      )}
    </div>
  );
}
