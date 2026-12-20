/**
 * Police tape + sticky notes of your worst commit messages. Feature child of the
 * `commit-crimes` ShameCard. Quotes are text nodes only.
 */

import { motion } from 'motion/react';
import type { Receipt, ShameItem } from '../../api/types';
import { QuoteText } from '../text/QuoteText';
import { Redacted } from '../text/Redacted';

export interface CommitCrimeWallProps {
  item: ShameItem;
  quotesWithheld: boolean;
}

const ROTATIONS = [-2, 1, -1, 2];

function NoteLabel({ receipt }: { receipt: Receipt }) {
  if (receipt.url && receipt.url.startsWith('https://')) {
    return (
      <a
        href={receipt.url}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all rounded-sm text-xs text-slate-600 underline decoration-slate-400 underline-offset-2 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
      >
        {receipt.label}
        <span aria-hidden="true"> ↗</span>
        <span className="sr-only"> (opens in new tab)</span>
      </a>
    );
  }
  return <span className="break-all text-xs text-slate-600">{receipt.label}</span>;
}

export function CommitCrimeWall({ item, quotesWithheld }: CommitCrimeWallProps) {
  const notes = item.receipts;
  return (
    <div className="my-2">
      <div className="relative flex h-10 items-center justify-center overflow-hidden rounded-sm bg-police-tape" aria-hidden="true">
        <span className="bg-yellow-400 px-3 py-0.5 text-xs font-black tracking-[0.3em] text-slate-950 sm:text-sm">
          COMMIT CRIMES · DO NOT CROSS
        </span>
      </div>
      {notes.length > 0 && (
        <motion.ul
          className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-3"
          aria-label="Commit messages entered into evidence"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.07 } } }}
        >
          {notes.map((r, i) => {
            const text = r.quote ?? r.title;
            return (
              <motion.li
                key={`${r.label}-${i}`}
                className="relative bg-amber-100 p-4 pt-5 font-mono text-slate-900 shadow-lg"
                variants={{
                  hidden: { opacity: 0, y: -30, rotate: 0 },
                  visible: { opacity: 1, y: 0, rotate: ROTATIONS[i % ROTATIONS.length], transition: { duration: 0.4, ease: 'easeOut' } },
                }}
              >
                <span className="absolute -top-2 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-shame-3 shadow" aria-hidden="true" />
                {text ? (
                  <QuoteText text={text} tone="light" className="block break-words text-sm leading-snug" />
                ) : quotesWithheld ? (
                  <Redacted tone="light" bars={2} />
                ) : null}
                {r.metric && (
                  <span className="mt-3 inline-block rounded bg-slate-900 px-1.5 text-[10px] uppercase tracking-wider text-amber-100">
                    {r.metric}
                  </span>
                )}
                <div className="mt-2">
                  <NoteLabel receipt={r} />
                </div>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
}
