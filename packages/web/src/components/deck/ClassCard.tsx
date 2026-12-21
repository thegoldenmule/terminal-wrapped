/**
 * The Reveal's collectible card: the persona as the player's class. The emblem is the art, the shame
 * score its power, the score label its rarity, the persona's line the flavour text and the
 * resolution its one quest.
 *
 * It is dealt face down and flips over (styles/classCard.css, plain CSS animations, so it plays on
 * every mount and not at all under reduced motion). With a mouse the card tilts towards the pointer
 * and the foil shifts with it. Every size inside is in cqw, a share of the card's width.
 */

import { useReducedMotion } from 'motion/react';
import { useRef, type CSSProperties, type PointerEvent } from 'react';
import type { Persona } from '../../api/types';
import { COPY } from '../../lib/copy';
import {
  CARD_INK, CARD_MUTED, CARD_PANEL, CARD_TEXT, cardName, classColour, emblemFor, PANEL_FOIL, RARITY_PLATE, rarityFor, unbroken,
} from '../../lib/gameCard';
import '../../styles/classCard.css';
import { ClassEmblem } from './ClassEmblem';

const TILT_DEG = 9;

export function ClassCard({ persona, score, scoreLabel }: { persona: Persona; score: number; scoreLabel: string }) {
  const reduce = useReducedMotion();
  const tilt = useRef<HTMLDivElement>(null);
  const rarity = rarityFor(score);
  const { lead, lines, size } = cardName(persona.name);
  const power = Math.round(score);

  /** x and y run from -1 to 1 across the card */
  const lean = (x: number, y: number) => {
    const s = tilt.current?.style;
    s?.setProperty('--px', x.toFixed(3));
    s?.setProperty('--py', y.toFixed(3));
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    lean(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  };

  const vars = {
    '--hue': classColour(persona.id),
    '--plate': RARITY_PLATE[rarity],
    '--panel-ink': CARD_PANEL,
    '--panel-foil': PANEL_FOIL,
    '--card-text': CARD_TEXT,
    '--card-muted': CARD_MUTED,
    '--card-ink': CARD_INK,
    '--tilt': `${TILT_DEG}deg`,
  } as CSSProperties;

  return (
    <div className="class-card" data-rarity={rarity} style={vars} onPointerMove={onPointerMove} onPointerLeave={() => lean(0, 0)}>
      <div className="class-card-glow" aria-hidden="true" />
      <div className="class-card-deal">
        <div ref={tilt} className="class-card-tilt">
          <div className="class-card-flip">
            <div className="class-card-face class-card-front">
              <div className="class-card-foil" aria-hidden="true" />
              <div className="class-card-art">
                <div className="class-card-foil" aria-hidden="true" />
                <ClassEmblem id={emblemFor(persona.id)} className="class-card-emblem" />
                <div className="class-card-foil class-card-shine" aria-hidden="true" />
              </div>
              <p className="class-card-power">
                <span className="sr-only">Score: {power} out of 100</span>
                <span aria-hidden="true">{power}</span>
              </p>
              <div className="class-card-panel">
                <p className="class-card-rarity">{scoreLabel}</p>
                {/* the slide's heading already says the name */}
                <p className="class-card-name" aria-hidden="true" style={{ fontSize: `${size}cqw` }}>
                  {lead && <span className="class-card-lead">{lead}</span>}
                  {lines.map((l) => (
                    <span key={l} className="block">
                      {l}
                    </span>
                  ))}
                </p>
                <p className="class-card-flavour">{persona.line}</p>
                <p className="class-card-quest">
                  <span className="class-card-quest-label">{COPY.resolution}</span> {unbroken(persona.sentence)}
                </p>
              </div>
            </div>
            <div className="class-card-face class-card-back" aria-hidden="true">
              <ClassEmblem id="generic" className="class-card-back-emblem" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
