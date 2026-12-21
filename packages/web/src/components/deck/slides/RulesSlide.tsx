/**
 * Rules Were Present as a rulebook: a paper sheet headed "Rules Were Present." lists the rules the
 * user was supposed to follow (lib/rules.ts). One by one each rule appears, a red strike draws
 * across it, and the user's own number lands beside it as a rubber stamp (count-up; each stamp
 * links to #charge-{id}). The hero's share line is the punchline under it, then "Brag about this"
 * and the paper trail. Reduced motion: everything at once, already struck. No receipt.
 */

import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import type { ShameItem } from '../../../api/types';
import { chargeAnchorId, splitStat } from '../../../lib/charges';
import { COPY } from '../../../lib/copy';
import { themeVars } from '../../../lib/palette';
import type { Rule } from '../../../lib/rules';
import { Footnote } from '../../evidence/Footnote';
import { CountUpText } from '../../motion/CountUp';
import { SlideHeading } from '../parts';
import { PRIMARY, SECONDARY } from '../styles';

const PAPER = themeVars('paper') as CSSProperties;
const COMPACT = 'px-3.5 py-2 text-sm sm:px-6 sm:py-3 sm:text-base';

/** seconds: the first rule, then one rule every STEP; the strike and the stamp follow inside a step */
const START = 0.55;
const STEP = 0.6;
const STRIKE_AT = 0.2;
const STAMP_AT = 0.55;

const sampledOf = (item: ShameItem) => item.basis === 'sample' && !!item.footnote;

const STRIKE: CSSProperties = {
  backgroundImage: 'linear-gradient(var(--accent), var(--accent))',
  backgroundRepeat: 'no-repeat',
  backgroundPosition: '0 58%',
  WebkitBoxDecorationBreak: 'clone',
  boxDecorationBreak: 'clone',
};
const STRUCK = '100% 0.2em';

/** A thick red line through the text, drawn left to right (each wrapped line at once). */
function Strike({ children, delay, reduce }: { children: ReactNode; delay: number; reduce: boolean }) {
  if (reduce) return <span style={{ ...STRIKE, backgroundSize: STRUCK }}>{children}</span>;
  return (
    <motion.span
      style={STRIKE}
      initial={{ backgroundSize: '0% 0.2em' }}
      animate={{ backgroundSize: STRUCK }}
      transition={{ delay, duration: 0.35, ease: [0.65, 0, 0.35, 1] }}
    >
      {children}
    </motion.span>
  );
}

/** The user's number, stamped: double red border, slightly crooked. Links to the paper trail. */
function Stamp({ item, delay, reduce }: { item: ShameItem; delay: number; reduce: boolean }) {
  const { lead, rest } = splitStat(item.stat);
  const sampled = sampledOf(item);
  const tilt = -6;
  return (
    <motion.a
      href={`#${chargeAnchorId(item.id)}`}
      initial={reduce ? false : { opacity: 0, scale: 2.4, rotate: tilt - 14 }}
      animate={{ opacity: 1, scale: 1, rotate: tilt }}
      transition={{ delay, type: 'spring', stiffness: 520, damping: 22 }}
      className="focus-ring inline-flex max-w-full items-baseline gap-1.5 whitespace-nowrap rounded-md border-[5px] border-double border-accent px-1.5 py-0.5 font-black sm:px-2 sm:py-1 uppercase leading-none text-accent"
    >
      {lead ? (
        <>
          <span className="text-xl tabular-nums tracking-tight sm:text-[2rem]">
            <CountUpText text={lead} delay={reduce ? 0 : delay} />
            {sampled && <span aria-hidden="true">*</span>}
          </span>
          {rest && <span className="text-xs tracking-wide sm:text-sm">{rest}</span>}
        </>
      ) : (
        <span className="text-sm tracking-wide">
          {item.stat}
          {sampled && <span aria-hidden="true">*</span>}
        </span>
      )}
    </motion.a>
  );
}

function RuleRow({ rule, n, reduce }: { rule: Rule; n: number; reduce: boolean }) {
  const at = START + (n - 1) * STEP;
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, x: -28 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: at, type: 'spring', stiffness: 300, damping: 26 }}
      className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:py-3"
    >
      <span aria-hidden="true" className="self-start font-black tabular-nums text-muted text-[clamp(1.1rem,min(4.6vw,3.6vh),1.9rem)] leading-tight">
        {n}
      </span>
      <span className="min-w-0 font-extrabold leading-tight tracking-tight text-[clamp(1.15rem,min(4.8vw,3.6vh),1.9rem)]">
        <Strike delay={at + STRIKE_AT} reduce={reduce}>
          {rule.text}
        </Strike>
      </span>
      <span className="col-start-2 justify-self-start sm:col-start-auto sm:justify-self-end">
        <Stamp item={rule.item} delay={at + STAMP_AT} reduce={reduce} />
      </span>
    </motion.li>
  );
}

export function RulesSlide({
  name,
  hero,
  rules,
  onShare,
  headingId,
}: {
  name: string;
  hero: ShameItem;
  rules: Rule[];
  onShare(): void;
  headingId: string;
}) {
  const reduce = !!useReducedMotion();
  const anySample = rules.some((r) => sampledOf(r.item));
  const after = START + rules.length * STEP + 0.15;
  const late = (extra = 0) =>
    reduce
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: 24 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: after + extra, type: 'spring' as const, stiffness: 260, damping: 24 },
        };
  return (
    <div className="grid min-w-0 gap-y-6 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-center md:gap-x-12">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 40, rotate: -6 }}
        animate={{ opacity: 1, y: 0, rotate: -1.5 }}
        transition={{ delay: 0.25, type: 'spring', stiffness: 220, damping: 20 }}
        className="min-w-0 rounded-2xl shadow-[10px_10px_0_0_var(--shape)]"
      >
        <div style={PAPER} className="rounded-2xl bg-bg px-4 py-4 text-fg sm:px-8 sm:py-6">
          <SlideHeading
            id={headingId}
            className="border-b-4 border-fg pb-2.5 font-black uppercase leading-none tracking-tight text-accent text-[clamp(1.3rem,min(6.2vw,6vh),3rem)]"
          >
            {name}.
          </SlideHeading>
          <ol className="divide-y-2 divide-line">
            {rules.map((rule, i) => (
              <RuleRow key={rule.item.id} rule={rule} n={i + 1} reduce={reduce} />
            ))}
          </ol>
        </div>
      </motion.div>
      <div className="min-w-0">
        <motion.p {...late()} className="font-black leading-[0.95] tracking-tight text-[clamp(1.9rem,min(8vw,8vh),4.5rem)]">
          {hero.shareLine}
        </motion.p>
        {anySample && (
          <motion.div {...late(0.1)}>
            <Footnote text={COPY.sampleNote} marker className="mt-4" />
          </motion.div>
        )}
        <motion.div {...late(0.15)} className="mt-5 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
          <button type="button" onClick={onShare} aria-label={`Share: ${hero.title}`} className={`${PRIMARY} ${COMPACT}`}>
            {COPY.brag} <span aria-hidden="true">→</span>
          </button>
          <a href={`#${chargeAnchorId(hero.id)}`} className={`${SECONDARY} ${COMPACT}`}>
            The paper trail
          </a>
        </motion.div>
      </div>
    </div>
  );
}
