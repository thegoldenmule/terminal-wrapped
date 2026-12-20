/**
 * Half-viewport chapter title card with one big counted-up number.
 */

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Highlight, SourceId } from '../../api/types';
import { formatCompact, formatNumber } from '../../lib/format';
import { iconFor } from '../../lib/icons';
import { SOURCE_STYLES } from '../../lib/styles';
import { CountUp } from '../motion/CountUp';
import { SourceIcon } from '../sources/SourceIcon';
import { RichText } from '../text/RichText';

export interface ChapterHeaderProps {
  source: SourceId;
  number: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  stat?: { value: number; format?: 'number' | 'compact'; label: string };
  /** highlightsFor(stats, source).slice(0, 3); not used for shell */
  headlines?: Highlight[];
  /** e.g. GitHubDataNotice */
  notice?: ReactNode;
}

const EYEBROW_LINE: Record<SourceId, string> = {
  shell: 'bg-shell-300/50',
  claude: 'bg-claude-300/50',
  github: 'bg-github-300/50',
};

const fadeUp = (delay: number, y = 12, duration = 0.5) => ({
  hidden: { opacity: 0, y },
  visible: { opacity: 1, y: 0, transition: { delay, duration, ease: 'easeOut' as const } },
});

export function ChapterHeader({ source, number, eyebrow, title, subtitle, stat, headlines, notice }: ChapterHeaderProps) {
  const style = SOURCE_STYLES[source];
  const fmt = stat?.format === 'compact' ? formatCompact : formatNumber;
  return (
    <motion.header
      className="min-h-[50vh] flex flex-col justify-center items-center text-center py-16"
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.4 }}
    >
      <motion.p
        variants={fadeUp(0, 0)}
        className={`flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] ${style.text}`}
      >
        <span aria-hidden="true" className={`h-px w-8 ${EYEBROW_LINE[source]}`} />
        <SourceIcon source={source} className="w-4 h-4" />
        <span>
          Chapter {number} · {eyebrow}
        </span>
        <span aria-hidden="true" className={`h-px w-8 ${EYEBROW_LINE[source]}`} />
      </motion.p>
      <motion.h2
        variants={fadeUp(0.1, 30, 0.6)}
        className={`mt-4 pb-2 text-5xl md:text-7xl font-black tracking-tight ${style.gradientText}`}
      >
        {title}
      </motion.h2>
      <motion.p variants={fadeUp(0.25)} className="mt-3 max-w-2xl text-lg text-slate-400">
        {subtitle}
      </motion.p>
      {stat && (
        <motion.div variants={fadeUp(0.35)} className="mt-8">
          <p className={`text-6xl md:text-8xl font-black tabular-nums ${style.accentText}`}>
            <CountUp value={stat.value} format={fmt} duration={1.4} delay={0.35} />
          </p>
          <p className="mt-2 text-sm uppercase tracking-wider text-slate-400">{stat.label}</p>
        </motion.div>
      )}
      {headlines && headlines.length > 0 && (
        <ul className="mt-10 flex flex-wrap justify-center gap-3">
          {headlines.slice(0, 3).map((h, i) => (
            <motion.li
              key={h.id}
              variants={fadeUp(0.8 + i * 0.08)}
              className={`rounded-full border ${style.border} bg-slate-900/60 px-4 py-2 text-sm text-slate-300`}
            >
              <span aria-hidden="true" className="mr-2">
                {iconFor(h.iconKey)}
              </span>
              <RichText text={h.description} boldClassName={`${style.text} font-semibold`} />
            </motion.li>
          ))}
        </ul>
      )}
      {notice && <div className="mt-8 w-full max-w-3xl text-left">{notice}</div>}
    </motion.header>
  );
}
