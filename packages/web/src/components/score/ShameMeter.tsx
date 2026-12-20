/**
 * The shame meter: gauge in the text colour with the score inside the arc and the label under it.
 */

import { CountUp } from '../motion/CountUp';
import { Gauge, type GaugeZone } from './Gauge';

const ZONES: GaugeZone[] = [
  { to: 15, strokeClass: 'stroke-fg opacity-20' },
  { to: 40, strokeClass: 'stroke-fg opacity-40' },
  { to: 70, strokeClass: 'stroke-fg opacity-70' },
  { to: 100, strokeClass: 'stroke-fg' },
];

export function ShameMeter({ score, label, size = 'md' }: { score: number; label: string; size?: 'md' | 'lg' }) {
  const clamped = Math.min(Math.max(Math.round(score), 0), 100);
  const lg = size === 'lg';
  return (
    <figure className="text-center">
      <div className={lg ? 'mx-auto max-w-md' : ''}>
        <Gauge value={clamped} max={100} zones={ZONES} ariaLabel={`Shame score ${clamped} out of 100: ${label}`}>
          <CountUp
            value={clamped}
            duration={1.4}
            className={`font-black leading-none tracking-tighter tabular-nums text-fg ${lg ? 'text-7xl sm:text-8xl' : 'text-6xl md:text-7xl'}`}
          />
        </Gauge>
      </div>
      <figcaption className="mt-4">
        <span className="block text-xs font-bold uppercase tracking-[0.3em] text-muted">Shame score / 100</span>
        <span className={`mt-1 block font-black uppercase tracking-tight text-fg ${lg ? 'text-3xl sm:text-4xl' : 'text-xl'}`}>{label}</span>
      </figcaption>
    </figure>
  );
}
