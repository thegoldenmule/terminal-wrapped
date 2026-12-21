/**
 * The back of The Reveal's card: every badge the user earned, and over them the one they opened.
 *
 * ClassCard owns which side is up and which badge is open, and all keys but Tab and Enter. The badges
 * are plain buttons in a grid sized to the card (lib/badges.ts); while one is open the grid is inert.
 */

import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { BADGE_MIN_PX, badgeGrid, METAL_PLATE, type Badge, type BadgeGrid } from '../../lib/badges';
import { splitStat } from '../../lib/charges';
import { COPY } from '../../lib/copy';
import { pluralize } from '../../lib/format';
import { BadgeIcon } from './BadgeIcons';

const SWIPE_PX = 40;

/** The badge itself, as wide as its box: metal, field, icon and the rank plate. */
export function BadgeMark({ badge }: { badge: Badge }) {
  return (
    <span className="badge-mark" data-metal={badge.metal} style={{ '--field': badge.field, '--metal': METAL_PLATE[badge.metal] } as CSSProperties} aria-hidden="true">
      <span className="badge-metal" />
      <span className="badge-field" />
      <BadgeIcon id={badge.icon} className="badge-icon" />
      <span className="badge-tag">{badge.tag}</span>
    </span>
  );
}

export interface BadgeSideProps {
  badges: Badge[];
  /** false while the class side is up: nothing here can be focused or read */
  up: boolean;
  /** the open badge, by index */
  open: number | null;
  onOpen(index: number): void;
  onStep(by: number): void;
  onClose(): void;
  /** the grid's columns, for ClassCard's arrow keys */
  onColumns(columns: number): void;
}

export function BadgeSide({ badges, up, open, onOpen, onStep, onClose, onColumns }: BadgeSideProps) {
  const box = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<BadgeGrid | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // clientWidth and clientHeight ignore the card's 3D transforms
    const read = () => {
      const next = badgeGrid(badges.length, el.clientWidth, el.clientHeight);
      onColumns(next.columns);
      setGrid((g) => (g && g.columns === next.columns && g.cell === next.cell && g.gap === next.gap ? g : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [badges.length, onColumns]);

  const count = badges.length;
  return (
    <div className="class-card-face class-card-badges" data-up={up || undefined} inert={!up}>
      <div className="class-card-foil" aria-hidden="true" />
      <div className="badge-panel">
        <div className="badge-shelf" inert={open !== null}>
          <h3 tabIndex={-1} data-badges-title className="badge-count">
            {count} {pluralize(count, 'badge')}
          </h3>
          <p className="badge-hint">{COPY.badgesHint}</p>
          <div ref={box} className="badge-box">
            {grid && (
              <ul className="badge-grid" style={{ width: grid.columns * grid.cell, rowGap: grid.gap, '--cell': `${grid.cell}px`, '--count': count } as CSSProperties}>
                {badges.map((badge, i) => (
                  <li key={badge.key} style={{ '--i': i } as CSSProperties}>
                    <button type="button" data-badge={badge.key} className="badge-button" aria-label={badge.name} aria-haspopup="dialog" onClick={() => onOpen(i)}>
                      <BadgeMark badge={badge} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {open !== null && <BadgeDetail badge={badges[open]} many={count > 1} onStep={onStep} onClose={onClose} />}
      </div>
    </div>
  );
}

function RoundButton({ label, className, onClick, children }: { label: string; className: string; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} className={`badge-round ${className}`} style={{ width: BADGE_MIN_PX, height: BADGE_MIN_PX }} onClick={onClick}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}

/** One badge, big, and what it is for. A sideways swipe goes to the next one. */
function BadgeDetail({ badge, many, onStep, onClose }: { badge: Badge; many: boolean; onStep(by: number): void; onClose(): void }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const { lead, rest } = splitStat(badge.stat ?? '');
  const onPointerUp = (e: PointerEvent) => {
    const start = from.current;
    from.current = null;
    if (!start || !many) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 1.5 * Math.abs(e.clientY - start.y)) onStep(dx < 0 ? 1 : -1);
  };
  return (
    <div
      role="dialog"
      aria-labelledby="badge-title"
      className="badge-detail"
      style={{ '--field': badge.field, '--metal': METAL_PLATE[badge.metal] } as CSSProperties}
      onPointerDown={(e) => {
        // a mouse drag selects text
        from.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        from.current = null;
      }}
    >
      <div className="badge-art">
        <div key={badge.key} className="badge-large">
          <BadgeMark badge={badge} />
        </div>
      </div>
      <div className="badge-text">
        <p className="badge-rank">{badge.rank}</p>
        <h4 id="badge-title" tabIndex={-1} data-badge-title className="badge-title">
          {badge.title}
        </h4>
        {badge.stat && (
          <p className="badge-stat">
            {lead && <span className="badge-stat-lead">{lead}</span>} {rest}
            {badge.sampled && <span aria-hidden="true">*</span>}
          </p>
        )}
        <p className="badge-line">{badge.line}</p>
        {badge.href && (
          <a href={badge.href} className="badge-trail">
            The paper trail
          </a>
        )}
        {badge.sampled && (
          <p className="badge-note">
            <span aria-hidden="true">* </span>
            {COPY.sampleNote}
          </p>
        )}
      </div>
      {/* after the text, so they are read last; drawn over the art */}
      {many && (
        <>
          <RoundButton label="Previous badge" className="badge-prev" onClick={() => onStep(-1)}>
            <path d="M15 5 L8 12 L15 19" />
          </RoundButton>
          <RoundButton label="Next badge" className="badge-next" onClick={() => onStep(1)}>
            <path d="M9 5 L16 12 L9 19" />
          </RoundButton>
        </>
      )}
      <RoundButton label="Close, back to all badges" className="badge-close" onClick={onClose}>
        <path d="M6 6 L18 18 M18 6 L6 18" />
      </RoundButton>
    </div>
  );
}
