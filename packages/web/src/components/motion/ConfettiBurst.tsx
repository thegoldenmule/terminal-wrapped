/**
 * Celebratory confetti burst animation
 */

import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';

export interface ConfettiBurstProps {
  count?: number;
  colors?: string[];
  trigger?: boolean;
}

const defaultColors = [
  '#a855f7', // primary purple
  '#14b8a6', // secondary teal
  '#22c55e', // accent green
  '#f97316', // orange
  '#ec4899', // pink
  '#3b82f6', // blue
];

interface Particle {
  id: number;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  color: string;
}

/** Deterministic PRNG (mulberry32) so renders stay pure. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ConfettiBurst({
  count = 30,
  colors = defaultColors,
  trigger = true,
}: ConfettiBurstProps) {
  const reduce = useReducedMotion();
  const particles = useMemo<Particle[]>(() => {
    const random = seededRandom(count * 7919 + colors.length);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      x: (random() - 0.5) * 400,
      y: (random() - 0.5) * 400,
      rotation: random() * 720 - 360,
      scale: random() * 0.5 + 0.5,
      color: colors[Math.floor(random() * colors.length)],
    }));
  }, [count, colors]);

  if (!trigger || reduce) {
    return null;
  }

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="relative w-full h-full">
        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className="absolute left-1/2 top-1/2 w-3 h-3 rounded-sm"
            style={{ backgroundColor: particle.color }}
            initial={{
              x: 0,
              y: 0,
              scale: 0,
              opacity: 0,
              rotate: 0,
            }}
            animate={{
              x: particle.x,
              y: particle.y,
              scale: [0, particle.scale, particle.scale, 0],
              opacity: [0, 1, 1, 0],
              rotate: particle.rotation,
            }}
            transition={{
              duration: 2,
              ease: 'easeOut',
              times: [0, 0.2, 0.8, 1],
            }}
          />
        ))}
      </div>
    </div>
  );
}
