/** An offense's stat as a big leading number with the rest of the words under it. */

import { splitStat } from '../../lib/charges';
import { CountUpText } from '../motion/CountUp';

export interface StatFigureProps {
  stat: string;
  sampled: boolean;
  /** hero = the deck's giant number */
  size: 'hero' | 'xl' | 'lg';
}

export function StatFigure({ stat, sampled, size }: StatFigureProps) {
  const { lead, rest } = splitStat(stat);
  const star = sampled ? (
    <span aria-hidden="true" className="align-top text-[0.5em] text-muted">
      *
    </span>
  ) : null;
  if (!lead) {
    return (
      <p
        className={`break-words font-black leading-tight tracking-tight text-fg ${
          size === 'hero' ? 'text-5xl sm:text-7xl' : size === 'xl' ? 'text-4xl md:text-5xl' : 'text-3xl'
        }`}
      >
        {rest}
        {star}
      </p>
    );
  }
  if (size === 'lg') {
    return (
      <p className="min-w-0 break-words">
        <span className="font-black leading-none tracking-tighter text-fg tabular-nums text-5xl md:text-6xl">
          <CountUpText text={lead} />
          {star}
        </span>
        {rest && <span className="ml-3 font-semibold text-fg text-lg">{rest}</span>}
      </p>
    );
  }
  if (size === 'hero') {
    return (
      <p className="min-w-0">
        <span className="block break-words font-black leading-[0.82] tracking-tighter text-fg tabular-nums text-[clamp(4.5rem,min(24vw,22vh),10rem)]">
          <CountUpText text={lead} />
          {star}
        </span>
        {rest && <span className="mt-3 block break-words text-2xl font-extrabold text-fg sm:text-3xl">{rest}</span>}
      </p>
    );
  }
  return (
    <p className="min-w-0">
      <span className={`block font-black leading-[0.9] tracking-tighter text-fg tabular-nums text-7xl md:text-8xl`}>
        <CountUpText text={lead} />
        {star}
      </span>
      {rest && <span className={`mt-2 block break-words font-semibold text-fg text-xl md:text-2xl`}>{rest}</span>}
    </p>
  );
}
