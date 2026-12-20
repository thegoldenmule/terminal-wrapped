/**
 * Semicircle gauge. SVG viewBox 0 0 200 112, r 88, pivot at (100, 100); 0..max maps onto 180°..0°.
 * The centre readout sits inside the arc, under the needle's reach, so nothing overlaps it.
 * Reduced motion → the needle starts at its final position.
 */

import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

export interface GaugeZone {
  /** upper bound of the zone, in value units */
  to: number;
  /** full literal Tailwind classes, e.g. "stroke-fg opacity-40" */
  strokeClass: string;
}

export interface GaugeProps {
  value: number;
  max: number;
  zones: GaugeZone[];
  ariaLabel: string;
  children?: ReactNode;
}

const CX = 100;
const CY = 100;
const R = 88;
const STROKE = 12;
const GAP_DEG = (2 / R) * (180 / Math.PI);

function polar(deg: number, r: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY - r * Math.sin(rad) };
}

function arc(fromDeg: number, toDeg: number, r: number) {
  const a = polar(fromDeg, r);
  const b = polar(toDeg, r);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

export function Gauge({ value, max, zones, ariaLabel, children }: GaugeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const safeMax = max > 0 ? max : 1;
  const target = Math.min(Math.max(value / safeMax, 0), 1);
  const progress = useMotionValue(reduce ? target : 0);

  useEffect(() => {
    if (reduce) {
      progress.set(target);
      return;
    }
    if (!inView) return;
    const controls = animate(progress, target, { type: 'spring', stiffness: 60, damping: 12 });
    return () => controls.stop();
  }, [inView, reduce, target, progress]);

  const deg = (p: number) => 180 - 180 * Math.min(Math.max(p, -0.02), 1.02);
  const x1 = useTransform(progress, (p) => polar(deg(p), 58).x);
  const y1 = useTransform(progress, (p) => polar(deg(p), 58).y);
  const x2 = useTransform(progress, (p) => polar(deg(p), 80).x);
  const y2 = useTransform(progress, (p) => polar(deg(p), 80).y);

  const segments = zones.map((z, i) => {
    const lower = i === 0 ? 0 : Math.min(zones[i - 1].to, safeMax);
    const upper = i === zones.length - 1 ? safeMax : Math.min(z.to, safeMax);
    const from = 180 - (lower / safeMax) * 180 - (i === 0 ? 0 : GAP_DEG / 2);
    const to = 180 - (upper / safeMax) * 180 + (i === zones.length - 1 ? 0 : GAP_DEG / 2);
    return { d: arc(from, to, R), cls: z.strokeClass };
  });

  return (
    <div ref={ref} className="relative mx-auto w-full max-w-sm">
      <svg viewBox="0 0 200 112" role="img" aria-label={ariaLabel} className="block w-full overflow-visible">
        {segments.map((s, i) => (
          <path key={i} d={s.d} fill="none" strokeWidth={STROKE} className={s.cls} />
        ))}
        <motion.line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-fg" strokeWidth={4} strokeLinecap="round" />
      </svg>
      {children && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[14%] flex flex-col items-center text-center">{children}</div>
      )}
    </div>
  );
}
