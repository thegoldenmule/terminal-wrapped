/**
 * Tokens as a bookshelf of War and Peace copies, plus the input/output/cache mix.
 */

import { motion } from 'motion/react';
import type { ClaudeStats } from '../../api/types';
import { formatCompact, formatNumber, formatPercent } from '../../lib/format';
import { ShareBar } from '../charts/ShareBar';
import { CountUp } from '../motion/CountUp';
import { RichText } from '../text/RichText';

export interface TokenShelfProps {
  tokens: ClaudeStats['tokens'];
}

const MAX_SPINES = 40;
const HEIGHTS = ['h-14', 'h-16', 'h-20', 'h-[4.5rem]'] as const;
const HEIGHT_PX = [56, 64, 80, 72] as const;

interface Spine {
  /** 0..1 of a full spine; 1 for whole */
  fraction: number;
}

function buildShelf(copies: number): { spines: Spine[]; unit: number; caption?: string } {
  if (!Number.isFinite(copies) || copies <= 0) return { spines: [], unit: 1 };
  if (copies < 1) {
    return {
      spines: [{ fraction: Math.max(copies, 0.08) }],
      unit: 1,
      caption: `${Math.round(copies * 100)}% of the way through War and Peace.`,
    };
  }
  let unit = 1;
  let perSpine = copies;
  if (copies > MAX_SPINES) {
    unit = 10 ** Math.ceil(Math.log10(copies / MAX_SPINES));
    perSpine = copies / unit;
  }
  const whole = Math.floor(perSpine);
  const rest = perSpine - whole;
  const spines: Spine[] = Array.from({ length: whole }, () => ({ fraction: 1 }));
  if (rest > 0.05) spines.push({ fraction: rest });
  return {
    spines,
    unit,
    caption: unit > 1 ? `each spine = ${formatNumber(unit)} copies` : undefined,
  };
}

export function TokenShelf({ tokens }: TokenShelfProps) {
  const copies = tokens.warAndPeace;
  const { spines, caption } = buildShelf(copies);
  const copiesText = copies.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const cacheShare = tokens.total > 0 ? tokens.cacheRead / tokens.total : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">Tokens burned</p>
        <span title={`${formatNumber(tokens.total)} tokens`}>
          <CountUp
            value={tokens.total}
            format={formatCompact}
            duration={1.4}
            className="block text-6xl font-black tabular-nums text-claude drop-shadow-[0_0_10px_rgba(223,122,82,0.5)] md:text-7xl"
          />
        </span>
        {copies > 0 && (
          <p className="mt-2 text-sm text-slate-300 md:text-base">
            ≈ <strong className="font-semibold text-slate-50">{copiesText}</strong> copies of <em>War and Peace</em>
          </p>
        )}
      </div>

      {spines.length > 0 && (
        <figure>
          <div
            role="img"
            aria-label={`A bookshelf of about ${copiesText} copies of War and Peace${caption && caption.startsWith('each') ? `, ${caption}` : ''}`}
            className="flex flex-wrap items-end gap-1"
          >
            {spines.map((s, i) => {
              const full = s.fraction >= 1;
              return (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className={`relative block w-3 rounded-sm bg-gradient-to-t from-claude-600 to-claude ${full ? HEIGHTS[i % HEIGHTS.length] : ''}`}
                  style={full ? undefined : { height: Math.max(6, HEIGHT_PX[i % HEIGHT_PX.length] * s.fraction) }}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.03, duration: 0.35, ease: 'easeOut' }}
                >
                  <span className="absolute inset-x-0 bottom-[30%] h-[2px] bg-amber-300/70" />
                </motion.span>
              );
            })}
          </div>
          <div className="mt-0.5 h-1 rounded-sm bg-slate-600" aria-hidden="true" />
          {caption && <figcaption className="mt-2 text-xs text-slate-400">{caption}</figcaption>}
        </figure>
      )}

      <div className="space-y-2">
        <ShareBar
          ariaLabel="Token mix"
          segments={[
            { key: 'input', label: 'Input', value: tokens.input },
            { key: 'output', label: 'Output', value: tokens.output },
            { key: 'cacheCreation', label: 'Cache writes', value: tokens.cacheCreation },
            { key: 'cacheRead', label: 'Cache reads', value: tokens.cacheRead },
          ]}
          format={(s) => (s > 0 && s < 0.01 ? '<1%' : formatPercent(s))}
        />
        {cacheShare > 0.5 && (
          <RichText
            as="p"
            className="text-sm text-slate-400"
            text={`**${formatPercent(cacheShare)}** of it was cache reads. Claude re-read your codebase. A lot.`}
          />
        )}
      </div>
    </div>
  );
}
