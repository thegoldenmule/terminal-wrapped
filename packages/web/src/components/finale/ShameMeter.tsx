/**
 * Shame score gauge. lg = the combined finale meter (stamp + alarm when ≥ 70, confetti when < 15);
 * sm = per-source mini meter.
 */

import { useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { SourceId } from '../../api/types';
import { meterZone, SOURCE_STYLES } from '../../lib/styles';
import { Gauge, type GaugeZone } from '../charts/Gauge';
import { ConfettiBurst } from '../motion/ConfettiBurst';
import { CountUp } from '../motion/CountUp';
import { ShameStamp } from '../motion/ShameStamp';
import { SourceIcon } from '../sources/SourceIcon';

export interface ShameMeterProps {
  score: number;
  label: string;
  size?: 'lg' | 'sm';
  /** sm: source name */
  caption?: string;
  source?: SourceId;
}

const ZONES: GaugeZone[] = [
  { to: 15, strokeClass: 'stroke-meter-clean', label: 'Squeaky Clean' },
  { to: 40, strokeClass: 'stroke-meter-chaotic', label: 'Mildly Chaotic' },
  { to: 70, strokeClass: 'stroke-meter-menace', label: 'Menace' },
  { to: 100, strokeClass: 'stroke-meter-disaster', label: 'Legendary Disaster' },
];

/** Needle spring + count-up take ~1.4s; the stamp/alarm land after that. */
const SETTLE_MS = 1600;

export function ShameMeter({ score, label, size = 'lg', caption, source }: ShameMeterProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  const [settled, setSettled] = useState(false);
  const clamped = Math.min(Math.max(Math.round(score), 0), 100);
  const zone = meterZone(clamped);
  const lg = size === 'lg';

  useEffect(() => {
    if (!inView) return;
    const t = window.setTimeout(() => setSettled(true), reduce ? 0 : SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [inView, reduce]);

  const disaster = lg && clamped >= 70;
  const clean = lg && clamped < 15;

  return (
    <div
      ref={ref}
      className={`relative rounded-2xl ${lg ? 'p-6 md:p-8' : 'p-4'} ${
        disaster && settled ? 'motion-safe:animate-alarm' : ''
      }`}
    >
      <Gauge
        value={clamped}
        max={100}
        zones={ZONES}
        size={size}
        ariaLabel={`${caption ? `${caption} shame score` : 'Shame score'} ${clamped} out of 100: ${label}`}
      >
        <CountUp
          value={clamped}
          duration={1.4}
          className={`font-black tabular-nums leading-none ${lg ? 'text-6xl md:text-7xl' : 'text-3xl'} ${zone.text}`}
        />
        <span
          className={`mt-1 font-semibold uppercase text-slate-300 ${lg ? 'text-sm tracking-wider' : 'text-[10px] leading-tight tracking-normal sm:tracking-wider'}`}
        >
          {label}
        </span>
      </Gauge>
      {!lg && caption && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-slate-300">
          {source && <SourceIcon source={source} className={`h-3.5 w-3.5 ${SOURCE_STYLES[source].text}`} />}
          {caption}
        </p>
      )}
      {disaster && settled && (
        <div className="pointer-events-none absolute right-2 top-2 md:right-6 md:top-6">
          <ShameStamp text={label} className="text-base md:text-lg" />
        </div>
      )}
      {clean && settled && <ConfettiBurst />}
    </div>
  );
}
