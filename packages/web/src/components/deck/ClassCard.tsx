/**
 * The Reveal's collectible card: the persona as the player's class. The emblem is the art, the shame
 * score its power, the score label its rarity, the persona's line the flavour text and the
 * resolution its one quest.
 *
 * It is dealt face down and flips over (styles/classCard.css, plain CSS animations, so it plays on
 * every mount and not at all under reduced motion). With a mouse the card tilts towards the pointer
 * and the foil shifts with it. Every size inside is in cqw, a share of the card's width.
 *
 * Its other side holds the badges (BadgeSide), and is the next slide: the deck says which side is up,
 * and the button under the card, or a click on it, asks the deck for the other one. Swipes and arrow
 * keys are the deck's on both sides, except in an open badge, where they go through the badges, and
 * for arrow keys once the keyboard is on a badge. Escape closes the badge, then turns the card back.
 */

import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import type { Persona } from '../../api/types';
import { badgeAfterKey, stepBadge, type Badge } from '../../lib/badges';
import { badgesButton, COPY } from '../../lib/copy';
import {
  CARD_INK, CARD_MUTED, CARD_PANEL, CARD_TEXT, cardName, classColour, emblemFor, PANEL_FOIL, RARITY_PLATE, rarityFor, unbroken,
} from '../../lib/gameCard';
import '../../styles/classCard.css';
import { BadgeSide } from './BadgeSide';
import { ClassEmblem } from './ClassEmblem';

const TILT_DEG = 9;
/** Less on the badge side, where the pointer has something to hit. */
const TILT_BADGES_DEG = 3;
/** A press that moved further than this was a drag or a swipe, not a click on the card. */
const DRAG_PX = 10;

export type CardSide = 'class' | 'badges';

export interface ClassCardProps {
  ref: RefObject<HTMLDivElement | null>;
  persona: Persona;
  score: number;
  scoreLabel: string;
  /** none: no button, and the card doesn't turn */
  badges: Badge[];
  /** the side the deck is on; it comes up once the card has landed */
  side: CardSide;
  /** the entrance is over or cut short: nothing of it plays */
  dealt: boolean;
  /** the card lies face up in its place, and can turn */
  landed: boolean;
  onLanded(): void;
  /** to the other side */
  onTurn(): void;
}

export function ClassCard({ ref: card, persona, score, scoreLabel, badges, side, dealt, landed, onLanded, onTurn }: ClassCardProps) {
  const reduce = useReducedMotion();
  const tilt = useRef<HTMLDivElement>(null);
  const rarity = rarityFor(score);
  const { lead, lines, size } = cardName(persona.name);
  const power = Math.round(score);

  /** the open badge, by index */
  const [open, setOpen] = useState<number | null>(null);
  /** the badge stepped to, for the live region; opening one moves focus instead */
  const [said, setSaid] = useState('');
  const columns = useRef(1);
  const pressedAt = useRef<{ x: number; y: number } | null>(null);
  /** the last thing used here was a pointer: a badge it left focused doesn't keep the arrow keys */
  const pointing = useRef(false);
  const turns = badges.length > 0 && landed;
  const turned = turns && side === 'badges';
  if (!turned && open !== null) setOpen(null);

  const close = useCallback(() => {
    setSaid('');
    setOpen(null);
  }, [setSaid, setOpen]);
  const step = (by: number) => {
    if (open === null) return;
    const next = stepBadge(open, by, badges.length);
    setOpen(next);
    setSaid(badges[next].name);
  };
  const setColumns = useCallback((n: number) => {
    columns.current = n;
  }, []);

  const back = open !== null ? close : onTurn;
  // Escape works wherever focus is, like the deck's own keys
  useEffect(() => {
    if (!turned) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turned, back]);

  // Focus goes into the badge that opened, and back to it when it closes. When the card turns, the
  // deck moves it to the slide's heading.
  const was = useRef<number | null>(null);
  useEffect(() => {
    const before = was.current;
    was.current = open;
    if (!turned || before === open) return;
    const focus = (selector: string) => card.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    if (open === null) focus(`[data-badge="${badges[before!].key}"]`);
    else if (before === null) focus('[data-badge-title]');
  }, [open, turned, badges, card]);

  const onCardClick = (e: MouseEvent) => {
    const from = pressedAt.current;
    pressedAt.current = null;
    if (!turns || (e.target as Element).closest('a,button')) return;
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > DRAG_PX) return;
    if (window.getSelection()?.toString()) return;
    back();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!turned || e.key === 'Escape' || e.altKey || e.ctrlKey || e.metaKey) return;
    // the deck listens on window: what is stopped here never reaches it
    if (open !== null) {
      e.stopPropagation();
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      step(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    const at = badges.findIndex((b) => b.key === (e.target as HTMLElement).dataset.badge);
    if (at < 0 || pointing.current) return;
    const to = badgeAfterKey(e.key, at, badges.length, columns.current);
    if (to === null) return;
    e.stopPropagation();
    e.preventDefault();
    card.current?.querySelector<HTMLElement>(`[data-badge="${badges[to].key}"]`)?.focus({ preventScroll: true });
  };

  /** x and y run from -1 to 1 across the card */
  const lean = (x: number, y: number) => {
    const s = tilt.current?.style;
    // the badge side is larger than the box this is measured in
    const clamp = (n: number) => Math.min(1, Math.max(-1, n)).toFixed(3);
    s?.setProperty('--px', clamp(x));
    s?.setProperty('--py', clamp(y));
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
    '--tilt': `${turned ? TILT_BADGES_DEG : TILT_DEG}deg`,
  } as CSSProperties;

  return (
    <div
      ref={card}
      className="class-card"
      data-rarity={rarity}
      data-turns={turns || undefined}
      data-turned={turned || undefined}
      data-no-advance={turns || undefined}
      data-no-swipe={open !== null || undefined}
      data-dealt={dealt || undefined}
      style={vars}
      onPointerDown={(e) => {
        pressedAt.current = { x: e.clientX, y: e.clientY };
        pointing.current = true;
      }}
      onKeyUp={(e) => {
        if (e.key === 'Tab') pointing.current = false;
      }}
      onPointerMove={onPointerMove}
      onPointerLeave={() => lean(0, 0)}
      onClick={onCardClick}
      onKeyDown={onKeyDown}
    >
      <div className="class-card-glow" aria-hidden="true" />
      <div className="class-card-deal">
        <div ref={tilt} className="class-card-tilt">
          <div
            className="class-card-flip"
            onAnimationEnd={(e) => {
              if (e.animationName === 'class-flip') onLanded();
            }}
          >
            <div className="class-card-face class-card-front" inert={turned}>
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
            {turns ? (
              <BadgeSide
                badges={badges}
                up={turned}
                open={open}
                onOpen={setOpen}
                onStep={step}
                onClose={close}
                onColumns={setColumns}
              />
            ) : (
              <div className="class-card-face class-card-back" aria-hidden="true">
                <ClassEmblem id="generic" className="class-card-back-emblem" />
              </div>
            )}
          </div>
        </div>
      </div>
      {turns &&
        (turned ? (
          <button key="back" type="button" className="class-turn class-turn-back" onClick={onTurn}>
            <span aria-hidden="true">←</span> {COPY.badgesBack}
          </button>
        ) : (
          <button key="badges" type="button" data-badges-button className="class-turn" onClick={onTurn}>
            {badgesButton(badges.length)} <span aria-hidden="true">→</span>
          </button>
        ))}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {said}
      </p>
    </div>
  );
}
