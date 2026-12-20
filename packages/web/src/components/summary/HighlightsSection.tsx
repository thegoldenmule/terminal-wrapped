/**
 * Highlights section
 */

import { motion } from 'motion/react';
import type { Highlight, QuirkyStats } from '../../api/types';
import { StaggeredList, StaggeredItem } from '../motion/StaggeredList';
import { iconFor } from '../../lib/icons';
import { RichText } from '../text/RichText';

export interface HighlightsSectionProps {
  highlights: Highlight[];
  quirky: QuirkyStats;
}

export function HighlightsSection({
  highlights,
  quirky,
}: HighlightsSectionProps) {
  return (
    <div className="space-y-8">
      {/* Highlights */}
      {highlights.length > 0 && (
        <StaggeredList className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {highlights.map((highlight) => (
            <StaggeredItem key={highlight.id}>
              <div className="bg-slate-800/30 backdrop-blur-md border border-slate-700/50 rounded-xl p-6 h-full">
                <div className="flex items-start gap-3">
                  <span className="text-2xl" aria-hidden="true">
                    {iconFor(highlight.iconKey)}
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-200">
                      {highlight.title}
                    </h3>
                    <RichText
                      as="p"
                      className="text-sm text-slate-400 mt-1"
                      text={highlight.description}
                      boldClassName="text-primary font-semibold"
                    />
                  </div>
                </div>
              </div>
            </StaggeredItem>
          ))}
        </StaggeredList>
      )}

      {/* Quirky stats */}
      <div className="grid grid-cols-3 gap-4">
        <motion.div
          className="bg-slate-800/30 backdrop-blur-md border border-slate-700/50 rounded-xl p-4 text-center"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <span className="text-2xl">🔓</span>
          <p className="text-2xl font-bold text-slate-200 mt-2">
            {quirky.sudoCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400">sudo commands</p>
        </motion.div>

        <motion.div
          className="bg-slate-800/30 backdrop-blur-md border border-slate-700/50 rounded-xl p-4 text-center"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
        >
          <span className="text-2xl">⚡</span>
          <p className="text-2xl font-bold text-slate-200 mt-2">
            {quirky.aliasLikeCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400">alias-like</p>
        </motion.div>

        <motion.div
          className="bg-slate-800/30 backdrop-blur-md border border-slate-700/50 rounded-xl p-4 text-center"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
        >
          <span className="text-2xl">💥</span>
          <p className="text-2xl font-bold text-slate-200 mt-2">
            {quirky.destructiveCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400">destructive</p>
        </motion.div>
      </div>
    </div>
  );
}
