/**
 * Single metric display card with glass effect
 */

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { formatNumber } from '../../lib/format';
import { CountUp } from '../motion/CountUp';

export interface MetricCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  accentColor?: 'primary' | 'secondary' | 'accent' | 'claude' | 'github' | 'danger';
  /** When value is a number, count up from 0 on first view. */
  countUp?: boolean;
  /** Formatter for numeric values (default formatNumber). */
  format?: (n: number) => string;
  className?: string;
}

const accentClasses = {
  primary: 'text-primary drop-shadow-[0_0_10px_rgba(168,85,247,0.5)]',
  secondary: 'text-secondary drop-shadow-[0_0_10px_rgba(20,184,166,0.5)]',
  accent: 'text-accent drop-shadow-[0_0_10px_rgba(34,197,94,0.5)]',
  claude: 'text-claude drop-shadow-[0_0_10px_rgba(223,122,82,0.5)]',
  github: 'text-github drop-shadow-[0_0_10px_rgba(56,163,245,0.5)]',
  danger: 'text-shame-3 drop-shadow-[0_0_10px_rgba(244,63,94,0.5)]',
};

export function MetricCard({
  label,
  value,
  subtitle,
  icon,
  accentColor = 'primary',
  countUp = false,
  format = formatNumber,
  className = '',
}: MetricCardProps) {
  const content =
    typeof value === 'number' ? (
      countUp ? (
        <CountUp value={value} format={format} />
      ) : (
        format(value)
      )
    ) : (
      value
    );

  return (
    <motion.div
      className={`
        bg-slate-800/30 backdrop-blur-md border border-slate-700/50
        rounded-xl p-6
        ${className}
      `}
      whileHover={{ scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 300 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm uppercase tracking-wider text-slate-400">{label}</p>
          <p className={`text-4xl font-bold mt-2 tabular-nums break-words ${accentClasses[accentColor]}`}>
            {content}
          </p>
          {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
        </div>
        {icon && <div className="text-slate-500">{icon}</div>}
      </div>
    </motion.div>
  );
}
