/**
 * Semicircle gauge (ShameMeter, RubberStampGauge).
 * SVG viewBox 0 0 200 120, r 90, pivot at (100, 100). 0..max maps onto 180°..0°.
 */

import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

export interface GaugeZone {
  /** upper bound of the zone, in value units */
  to: number;
  /** full literal Tailwind class, e.g. 'stroke-meter-clean' */
  strokeClass: string;
  label?: string;
}

export interface GaugeProps {
  value: number;
  max: number;
  zones: GaugeZone[];
  ticks?: { value: number; label: string }[];
  size?: 'sm' | 'lg';
  ariaLabel: string;
  /** centre readout */
  children?: ReactNode;
  className?: string;
}

const CX = 100;
const CY = 100;
const R = 90;
/** 2px gap between zones, expressed in degrees on the r=90 arc */
const GAP_DEG = (2 / R) * (180 / Math.PI);
/** zones narrower than this are widened so they stay visible */
const MIN_ZONE_DEG = 3;

function polar(deg: number, r: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY - r * Math.sin(rad) };
}

/** value fraction (0..1) → angle in degrees (180 = left, 0 = right) */
function fracToDeg(frac: number) {
  return 180 - 180 * frac;
}

function arcPath(fromDeg: number, toDeg: number, r: number) {
  // fromDeg > toDeg; we draw clockwise on screen (left → over the top → right).
  const a = polar(fromDeg, r);
  const b = polar(toDeg, r);
  const large = fromDeg - toDeg > 180 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/** Converts zones to angular segments, widening slivers so every zone is visible. */
function zoneSegments(zones: GaugeZone[], max: number) {
  const segs: { from: number; to: number; zone: GaugeZone }[] = [];
  let cursor = 0; // in degrees of sweep, 0..180
  let prevTo = 0;
  zones.forEach((zone, i) => {
    const isLast = i === zones.length - 1;
    const upper = isLast ? max : Math.min(Math.max(zone.to, prevTo), max);
    const span = ((upper - prevTo) / max) * 180;
    prevTo = upper;
    if (span <= 0 && !isLast) return;
    const start = cursor;
    let end = isLast ? 180 : Math.max(start + span, start + MIN_ZONE_DEG);
    end = Math.min(end, 180);
    cursor = end;
    if (end > start) segs.push({ from: start, to: end, zone });
  });
  return segs.map((s, i) => ({
    zone: s.zone,
    // apply half the gap on inner edges only
    fromDeg: 180 - s.from - (i === 0 ? 0 : GAP_DEG / 2),
    toDeg: 180 - s.to + (i === segs.length - 1 ? 0 : GAP_DEG / 2),
  }));
}

export function Gauge({ value, max, zones, ticks = [], size = 'lg', ariaLabel, children, className = '' }: GaugeProps) {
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

  // Needle rides inside the arc (r 56 → 80) so it never covers the centre readout.
  const clamp = (p: number) => Math.min(Math.max(p, -0.03), 1.03);
  const x1 = useTransform(progress, (p) => polar(fracToDeg(clamp(p)), 56).x);
  const y1 = useTransform(progress, (p) => polar(fracToDeg(clamp(p)), 56).y);
  const x2 = useTransform(progress, (p) => polar(fracToDeg(clamp(p)), 80).x);
  const y2 = useTransform(progress, (p) => polar(fracToDeg(clamp(p)), 80).y);

  const strokeWidth = size === 'sm' ? 10 : 14;
  const segments = zoneSegments(zones, safeMax);
  const labelledZones = zones.filter((z) => z.label);

  return (
    <div ref={ref} className={`relative mx-auto w-full ${size === 'sm' ? 'max-w-[240px]' : 'max-w-md'} ${className}`}>
      <svg viewBox="0 0 200 120" role="img" aria-label={ariaLabel} className="block w-full overflow-visible">
        {segments.map((s, i) => (
          <path
            key={i}
            d={arcPath(s.fromDeg, s.toDeg, R)}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="butt"
            className={`${s.zone.strokeClass} opacity-90`}
          />
        ))}
        {ticks.map((t, i) => {
          const deg = fracToDeg(Math.min(Math.max(t.value / safeMax, 0), 1));
          const a = polar(deg, R - strokeWidth / 2 - 4);
          const b = polar(deg, R + strokeWidth / 2 + 4);
          const leftHalf = a.x < CX;
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-slate-100" strokeWidth={1.5} />
              <text
                x={leftHalf ? Math.max(a.x - 6, 0) : Math.min(a.x + 6, 200)}
                y={117}
                textAnchor={leftHalf ? 'start' : 'end'}
                className="fill-slate-300"
                fontSize={size === 'sm' ? 8 : 7}
              >
                {t.label}
              </text>
            </g>
          );
        })}
        <motion.line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          className="stroke-slate-50"
          strokeWidth={size === 'sm' ? 3 : 4}
          strokeLinecap="round"
        />
      </svg>
      {children && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[17%] flex flex-col items-center text-center">
          {children}
        </div>
      )}
      {size === 'lg' && labelledZones.length > 0 && (
        <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-400" aria-hidden="true">
          {labelledZones.map((z, i) => (
            <li key={i} className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 12 4" className="h-1 w-3">
                <line x1="0" y1="2" x2="12" y2="2" strokeWidth={4} className={z.strokeClass} />
              </svg>
              {z.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
