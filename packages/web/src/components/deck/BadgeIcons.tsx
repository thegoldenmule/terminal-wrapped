/**
 * The badge icons: one bold, flat drawing per offense, one for the misspellings, and a question mark
 * for an offense this build doesn't know. Drawn for about 45px, so few shapes and thick lines.
 * Decorative; the badge's name says the rest. Which icon and field colour go together is in lib/badges.ts.
 */

import type { ReactNode } from 'react';
import type { BadgeIconId } from '../../lib/badges';

const INK = '#0c0c10';
const WHITE = '#ffffff';
const CREAM = '#fff4df';
const GOLD = '#ffc933';
const STEEL = '#c5c8d8';
const DARK = '#2b2b3d';
const RED = '#e3203f';
const PINK = '#ff7fb8';
const GREEN = '#17a55a';
const BLUE = '#1f7bff';
const SKIN = '#f0bd8c';
const BROWN = '#8a5230';

const line = { stroke: INK, strokeWidth: 8, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** a stroke with no fill */
const pen = (stroke: string, strokeWidth: number) =>
  ({ fill: 'none', stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

function Letters({ x, y, size, fill, children }: { x: number; y: number; size: number; fill: string; children: string }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={900} textAnchor="middle" fill={fill}>
      {children}
    </text>
  );
}

const ART: Record<BadgeIconId, ReactNode> = {
  // a cowboy hat
  'cowboy-merge': (
    <>
      <path d="M50 124 Q50 42 76 34 Q92 32 100 46 Q108 32 124 34 Q150 42 150 124 Z" fill={BROWN} {...line} />
      <path d="M50 98 Q100 116 150 98 L151 126 Q100 142 49 126 Z" fill={RED} {...line} />
      <path d="M4 104 Q20 92 48 118 Q100 144 152 118 Q180 92 196 104 Q186 168 100 168 Q14 168 4 104 Z" fill="#b8743a" {...line} />
    </>
  ),
  // a boxing glove
  'force-pushes': (
    <>
      <path d="M60 138 Q24 116 28 74 Q34 20 102 20 Q172 20 174 80 Q174 118 150 142 Z" fill={RED} {...line} />
      <path d="M32 86 Q62 70 88 82 Q104 92 92 106 Q74 120 46 112" fill={RED} {...line} />
      <path d="M72 42 Q90 34 112 36" {...pen('#ff8f9f', 10)} />
      <rect x="56" y="136" width="98" height="46" rx="10" fill={WHITE} {...line} />
      <path d="M60 159 H150" {...pen(RED, 10)} />
    </>
  ),
  // a crown
  'admin-merges': (
    <>
      <path d="M28 146 L14 62 L62 98 L100 32 L138 98 L186 62 L172 146 Z" fill={GOLD} {...line} />
      <rect x="24" y="142" width="152" height="34" rx="8" fill="#f09a1c" {...line} />
      <g {...line}>
        <circle cx="14" cy="56" r="12" fill={RED} />
        <circle cx="100" cy="28" r="14" fill={RED} />
        <circle cx="186" cy="56" r="12" fill={RED} />
      </g>
      <path d="M100 100 L114 118 L100 136 L86 118 Z" fill="#39c6e8" {...line} strokeWidth={6} />
    </>
  ),
  // a lit bomb with FRI on it
  'friday-merges': (
    <>
      <path d="M136 62 Q146 30 172 42" {...pen(INK, 18)} />
      <path d="M136 62 Q146 30 172 42" {...pen(CREAM, 7)} />
      <rect x="116" y="50" width="38" height="32" rx="5" fill="#555770" {...line} transform="rotate(38 135 66)" />
      <circle cx="90" cy="118" r="70" fill={DARK} {...line} />
      <path d="M44 92 Q54 72 74 66" {...pen('#7d80a0', 9)} />
      <path d="M176 10 L182 30 L200 28 L188 44 L198 62 L178 58 L166 74 L162 54 L142 48 L160 38 L158 18 Z" fill={GOLD} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <Letters x={90} y={139} size={58} fill={WHITE}>
        FRI
      </Letters>
    </>
  ),
  // a ghost, both arms up
  'ghost-towns': (
    <>
      <path
        d="M44 178 V126 Q12 122 14 92 Q30 84 46 98 V78 a54 54 0 0 1 108 0 V98 Q170 84 186 92 Q188 122 156 126 V178 Q146 192 136 178 Q127 166 118 178 Q109 192 100 178 Q91 166 82 178 Q73 192 64 178 Q54 166 44 178 Z"
        fill={WHITE}
        {...line}
      />
      <ellipse cx="80" cy="80" rx="10" ry="14" fill={INK} />
      <ellipse cx="120" cy="80" rx="10" ry="14" fill={INK} />
      <ellipse cx="100" cy="118" rx="13" ry="17" fill={INK} />
    </>
  ),
  // a tombstone
  'stale-prs': (
    <>
      <path d="M40 176 V84 a60 60 0 0 1 120 0 V176 Z" fill={STEEL} {...line} />
      <path d="M58 88 a42 42 0 0 1 24 -40" {...pen(WHITE, 9)} />
      <Letters x={100} y={122} size={58} fill={INK}>
        RIP
      </Letters>
      <path d="M8 184 Q18 152 44 168 Q62 146 88 166 Q116 148 138 166 Q170 148 192 184 Z" fill={GREEN} {...line} />
    </>
  ),
  // an hourglass
  'draft-forever': (
    <>
      <path d="M54 40 H146 Q146 82 112 100 Q146 118 146 160 H54 Q54 118 88 100 Q54 82 54 40 Z" fill="#dff7ff" {...line} />
      <path d="M72 70 H128 Q120 86 100 98 Q80 86 72 70 Z" fill="#f09a1c" />
      <path d="M100 92 V136" {...pen('#f09a1c', 7)} />
      <path d="M62 158 Q70 126 100 122 Q130 126 138 158 Z" fill="#f09a1c" />
      <rect x="36" y="18" width="128" height="26" rx="8" fill={BROWN} {...line} />
      <rect x="36" y="156" width="128" height="26" rx="8" fill={BROWN} {...line} />
    </>
  ),
  // a flower that gave up
  'left-to-die': (
    <>
      <path d="M88 124 V84 Q88 34 122 34 Q152 36 150 70" {...pen(INK, 24)} />
      <path d="M88 124 V84 Q88 34 122 34 Q152 36 150 70" {...pen('#7da33a', 9)} />
      <path d="M86 100 Q52 72 30 104 Q56 122 86 100 Z" fill="#7da33a" {...line} />
      <g fill={PINK} {...line}>
        <ellipse cx="124" cy="92" rx="13" ry="21" transform="rotate(34 124 92)" />
        <ellipse cx="176" cy="92" rx="13" ry="21" transform="rotate(-34 176 92)" />
        <ellipse cx="138" cy="112" rx="13" ry="22" transform="rotate(12 138 112)" />
        <ellipse cx="164" cy="112" rx="13" ry="22" transform="rotate(-12 164 112)" />
      </g>
      <circle cx="150" cy="82" r="19" fill={GOLD} {...line} />
      <path d="M50 134 H128 L118 186 H60 Z" fill="#d9622b" {...line} />
      <rect x="40" y="116" width="98" height="26" rx="6" fill="#ee7a3c" {...line} />
      <ellipse cx="164" cy="178" rx="9" ry="16" fill={PINK} {...line} strokeWidth={6} transform="rotate(74 164 178)" />
    </>
  ),
  // a kitten left in a cardboard box
  'abandoned-new-repos': (
    <>
      <path d="M54 112 V32 L82 56 H118 L146 32 V112 Z" fill="#55586f" {...line} />
      <g fill={GOLD} {...line} strokeWidth={6}>
        <circle cx="80" cy="84" r="16" />
        <circle cx="120" cy="84" r="16" />
      </g>
      <circle cx="80" cy="86" r="8" fill={INK} />
      <circle cx="120" cy="86" r="8" fill={INK} />
      <path d="M30 108 L4 130 L20 146 L34 134 Z M170 108 L196 130 L180 146 L166 134 Z" fill="#e0a869" {...line} />
      <rect x="28" y="106" width="144" height="80" rx="4" fill="#c98b4b" {...line} />
      <path d="M84 110 H116 V148 H84 Z" fill={CREAM} />
    </>
  ),
  // a rubber stamp and its tick
  'rubber-stamp': (
    <>
      <path d="M84 62 H116 L124 104 H76 Z" fill={BROWN} {...line} />
      <circle cx="100" cy="42" r="31" fill="#b9793f" {...line} />
      <path d="M84 38 Q88 24 102 23" {...pen(CREAM, 8)} />
      <path d="M40 100 H160 V130 H40 Z" fill="#3a4db0" {...line} />
      <rect x="34" y="128" width="132" height="18" rx="4" fill={RED} {...line} />
      <path d="M72 170 L92 186 L134 160" {...pen(RED, 14)} />
    </>
  ),
  // thumbs up
  'lgtm-huge': (
    <>
      <path
        d="M70 92 L98 34 Q104 14 124 22 Q144 32 134 64 L128 80 H164 Q184 82 182 102 Q182 112 174 116 Q182 126 176 138 Q172 144 166 146 Q170 160 160 168 Q152 176 140 176 H92 Q78 176 70 166 Z"
        fill={GOLD}
        {...line}
      />
      <path d="M142 116 H172 M140 146 H164" {...pen(INK, 7)} />
      <rect x="20" y="84" width="50" height="96" rx="8" fill={BLUE} {...line} />
    </>
  ),
  // the green tick, cracked right through
  'approved-then-reverted': (
    <>
      <circle cx="100" cy="100" r="84" fill={GREEN} {...line} />
      <path d="M42 100 L82 142 L156 58" {...pen(WHITE, 26)} />
      <path d="M118 6 L96 52 L126 84 L92 118 L116 150 L96 196" {...pen(INK, 19)} strokeLinejoin="miter" />
      <path d="M124 -8 L96 52 L126 84 L92 118 L116 150 L90 210" {...pen('#ffd84a', 6)} strokeLinejoin="miter" />
    </>
  ),
  // a baby robot with a dummy
  'bot-babysitter': (
    <>
      <path d="M100 42 V24" {...pen(INK, 9)} />
      <circle cx="100" cy="18" r="13" fill={GOLD} {...line} />
      <rect x="10" y="76" width="28" height="44" rx="10" fill={BLUE} {...line} />
      <rect x="162" y="76" width="28" height="44" rx="10" fill={BLUE} {...line} />
      <rect x="28" y="40" width="144" height="128" rx="56" fill="#e6e9f4" {...line} />
      <circle cx="70" cy="90" r="18" fill={INK} />
      <circle cx="130" cy="90" r="18" fill={INK} />
      <circle cx="76" cy="83" r="6" fill={WHITE} />
      <circle cx="136" cy="83" r="6" fill={WHITE} />
      <ellipse cx="100" cy="134" rx="42" ry="21" fill={GOLD} {...line} />
      <circle cx="100" cy="158" r="20" {...pen(INK, 24)} />
      <circle cx="100" cy="158" r="20" {...pen(WHITE, 9)} />
      <circle cx="100" cy="134" r="11" fill={RED} {...line} strokeWidth={6} />
    </>
  ),
  // a terminal that says yes
  'terminal-approvals': (
    <>
      <rect x="14" y="30" width="172" height="142" rx="18" fill="#191926" {...line} />
      <path d="M18 62 V48 Q18 34 32 34 H168 Q182 34 182 48 V62 Z" fill={STEEL} />
      <circle cx="38" cy="48" r="7" fill={RED} />
      <circle cx="60" cy="48" r="7" fill="#f09a1c" />
      <path d="M42 90 L68 114 L42 138" {...pen(WHITE, 14)} />
      <path d="M92 118 L112 138 L156 88" {...pen('#3ff08a', 17)} />
    </>
  ),
  // read, and that was it
  'ignored-reviews': (
    <>
      <path
        d="M38 26 H162 Q188 26 188 52 V118 Q188 144 162 144 H90 L48 182 V144 H38 Q12 144 12 118 V52 Q12 26 38 26 Z"
        fill={WHITE}
        {...line}
      />
      <path d="M36 88 L60 112 L108 60 M88 108 L94 112 L142 60" {...pen(BLUE, 16)} />
    </>
  ),
  // a bell nobody answered
  'ghosted-issues': (
    <>
      <path d="M72 152 a24 24 0 0 0 48 0 Z" fill="#f09a1c" {...line} />
      <path d="M96 22 Q148 26 150 88 Q150 122 176 150 H16 Q42 122 42 88 Q44 26 96 22 Z" fill={GOLD} {...line} />
      <path d="M66 88 Q66 58 84 48" {...pen(WHITE, 10)} />
      <circle cx="144" cy="54" r="44" fill={RED} {...line} />
      <Letters x={143} y={71} size={48} fill={WHITE}>
        99
      </Letters>
    </>
  ),
  // a traffic light on red
  'merged-red': (
    <>
      <path d="M40 34 H160 L148 62 H52 Z M40 88 H160 L148 116 H52 Z M40 142 H160 L148 168 H52 Z" fill={GOLD} {...line} />
      <rect x="58" y="8" width="84" height="184" rx="24" fill={DARK} {...line} />
      <circle cx="100" cy="44" r="27" fill="#ff2f4f" />
      <path d="M88 36 Q92 28 102 27" {...pen('#ffc2cb', 7)} />
      <circle cx="100" cy="101" r="21" fill="#6b5a1e" />
      <circle cx="100" cy="154" r="21" fill="#1c5a38" />
    </>
  ),
  // the Z key
  reverted: (
    <>
      <path d="M44 22 H156 Q170 22 174 36 L188 158 Q188 180 166 180 H34 Q12 180 12 158 L26 36 Q30 22 44 22 Z" fill="#9aa0ba" {...line} />
      <rect x="40" y="24" width="120" height="116" rx="18" fill={WHITE} {...line} strokeWidth={6} />
      <Letters x={100} y={118} size={100} fill={INK}>
        Z
      </Letters>
    </>
  ),
  // a burst pipeline
  'red-pr-rate': (
    <>
      <path d="M90 86 Q84 44 48 34 M108 86 Q116 44 152 34 M99 86 V24" {...pen(INK, 26)} />
      <path d="M90 86 Q84 44 48 34 M108 86 Q116 44 152 34 M99 86 V24" {...pen('#49b4ff', 11)} />
      <rect x="-4" y="92" width="208" height="58" fill="#e07a34" {...line} />
      <path d="M4 108 H70 M130 108 H196" {...pen('#ffc08f', 8)} />
      <rect x="20" y="80" width="30" height="82" rx="6" fill="#b8531b" {...line} />
      <rect x="150" y="80" width="30" height="82" rx="6" fill="#b8531b" {...line} />
      <path d="M82 92 L94 112 L84 124 L104 148 L106 126 L118 112 L112 92 Z" fill={INK} />
      <path d="M100 160 Q116 182 100 188 Q84 182 100 160 Z" fill="#49b4ff" {...line} strokeWidth={6} />
    </>
  ),
  // dizzy
  'fix-spiral': (
    <>
      <circle cx="100" cy="102" r="84" fill={GOLD} {...line} />
      <g fill={WHITE} {...line} strokeWidth={6}>
        <circle cx="64" cy="86" r="31" />
        <circle cx="136" cy="86" r="31" />
      </g>
      <path d="M61 86 a5 5 0 0 1 10 0 a10 10 0 0 1 -20 0 a15 15 0 0 1 30 0 a20 20 0 0 1 -34 13" {...pen(INK, 6)} />
      <path d="M133 86 a5 5 0 0 1 10 0 a10 10 0 0 1 -20 0 a15 15 0 0 1 30 0 a20 20 0 0 1 -34 13" {...pen(INK, 6)} />
      <path d="M58 148 Q70 130 82 146 T106 146 T130 146 Q136 150 144 142" {...pen(INK, 10)} />
    </>
  ),
  // eyes glued to it
  'ci-babysitter': (
    <>
      <ellipse cx="54" cy="100" rx="46" ry="66" fill={WHITE} {...line} />
      <ellipse cx="146" cy="100" rx="46" ry="66" fill={WHITE} {...line} />
      <path d="M16 76 L34 86 L28 98 M22 134 L38 122 M184 66 L170 74 M184 128 L170 120" {...pen(RED, 6)} />
      <circle cx="70" cy="106" r="24" fill={INK} />
      <circle cx="162" cy="106" r="24" fill={INK} />
      <circle cx="78" cy="96" r="8" fill={WHITE} />
      <circle cx="170" cy="96" r="8" fill={WHITE} />
    </>
  ),
  // a U-turn sign
  'self-revert': (
    <>
      <rect x="33" y="33" width="134" height="134" rx="16" fill={GOLD} {...line} transform="rotate(45 100 100)" />
      <path d="M72 144 V88 a27 27 0 0 1 54 0 V104" {...pen(INK, 18)} strokeLinecap="butt" />
      <path d="M98 100 H154 L126 138 Z" fill={INK} />
    </>
  ),
  // humble pie
  concessions: (
    <>
      <path d="M66 42 Q54 28 68 12 M100 38 Q88 24 102 8 M134 42 Q122 28 136 12" {...pen(WHITE, 10)} />
      <path d="M22 118 Q30 58 100 56 Q170 58 178 118 Z" fill="#eda645" {...line} />
      <path d="M100 74 V96 M68 84 L60 102 M132 84 L140 102" {...pen('#8f2442', 11)} />
      <path d="M32 126 H168 L148 176 H52 Z" fill={STEEL} {...line} />
      <path d="M14 118 a15 15 0 0 1 28 -4 a16 16 0 0 1 29 0 a16 16 0 0 1 29 0 a16 16 0 0 1 29 0 a16 16 0 0 1 29 0 a15 15 0 0 1 28 4 Q186 134 170 134 H30 Q14 134 14 118 Z" fill="#d98524" {...line} />
    </>
  ),
  // the page, with a big red X on it, and the pencil it goes back to
  'changes-requested': (
    <>
      <rect x="26" y="14" width="122" height="168" rx="8" fill={WHITE} {...line} />
      <path d="M46 42 H128 M46 156 H104" {...pen('#b4b8ca', 10)} />
      <path d="M56 68 L118 132 M118 68 L56 132" {...pen(RED, 18)} />
      <g transform="rotate(38 150 130)">
        <path d="M134 66 H168 V158 L151 190 L134 158 Z" fill={GOLD} {...line} />
        <path d="M134 158 L151 190 L168 158 Z" fill={SKIN} {...line} />
        <rect x="134" y="50" width="34" height="24" rx="6" fill={PINK} {...line} />
      </g>
    </>
  ),
  // the bin it went in
  'rejected-issues': (
    <>
      <path d="M58 82 L48 44 L78 52 L92 22 L116 46 L144 32 L144 82 Z" fill={WHITE} {...line} />
      <path d="M74 66 L92 54 M112 66 L128 52" {...pen('#b4b8ca', 7)} />
      <path d="M42 84 H158 L146 186 H54 Z" fill="#8790ab" {...line} />
      <path d="M78 108 L82 166 M100 108 V166 M122 108 L118 166" {...pen(INK, 9)} />
      <rect x="28" y="72" width="144" height="24" rx="10" fill={STEEL} {...line} />
    </>
  ),
  // the co-author: a robot with a beret and a moustache
  'ai-coauthor': (
    <>
      <rect x="18" y="92" width="26" height="42" rx="8" fill={GOLD} {...line} />
      <rect x="156" y="92" width="26" height="42" rx="8" fill={GOLD} {...line} />
      <rect x="38" y="56" width="124" height="126" rx="20" fill={STEEL} {...line} />
      <rect x="54" y="78" width="92" height="40" rx="18" fill={INK} />
      <circle cx="78" cy="98" r="11" fill="#5cf2ff" />
      <circle cx="122" cy="98" r="11" fill="#5cf2ff" />
      <path d="M100 138 Q80 122 66 138 Q58 148 46 140 Q54 166 84 158 Q96 154 100 148 Q104 154 116 158 Q146 166 154 140 Q142 148 134 138 Q120 122 100 138 Z" fill={INK} />
      <path d="M112 20 Q116 8 126 6" {...pen(INK, 10)} />
      <path d="M26 60 Q22 16 104 16 Q180 18 174 54 Q170 68 142 66 Q80 60 50 72 Q30 76 26 60 Z" fill={RED} {...line} />
    </>
  ),
  // a burglar
  'commit-crimes': (
    <>
      <path d="M36 88 Q36 182 100 188 Q164 182 164 88 Z" fill={SKIN} {...line} />
      <path d="M28 82 H172 V110 Q150 124 122 116 L100 108 L78 116 Q50 124 28 110 Z" fill={INK} />
      <ellipse cx="70" cy="98" rx="14" ry="10" fill={WHITE} />
      <ellipse cx="130" cy="98" rx="14" ry="10" fill={WHITE} />
      <circle cx="75" cy="98" r="6" fill={INK} />
      <circle cx="135" cy="98" r="6" fill={INK} />
      <path d="M74 146 Q104 164 130 138" {...pen(INK, 9)} />
      <path d="M34 80 Q34 14 100 14 Q166 14 166 80 Z" fill={WHITE} {...line} />
      <path d="M46 46 Q100 34 154 46" {...pen(INK, 14)} strokeLinecap="butt" />
      <rect x="24" y="62" width="152" height="26" rx="12" fill={DARK} {...line} />
    </>
  ),
  // a bee
  typos: (
    <>
      <g fill="#dff7ff" {...line}>
        <ellipse cx="86" cy="52" rx="24" ry="38" transform="rotate(-24 86 52)" />
        <ellipse cx="128" cy="50" rx="22" ry="36" transform="rotate(18 128 50)" />
      </g>
      <path d="M176 108 L198 118 L174 130 Z" fill={INK} {...line} />
      <ellipse cx="108" cy="120" rx="74" ry="54" fill={GOLD} {...line} />
      <path d="M92 70 Q104 120 92 170 M126 70 Q138 120 126 170 M156 82 Q164 120 156 158" {...pen(INK, 16)} strokeLinecap="butt" />
      <path d="M44 78 Q30 66 34 48 M62 70 Q54 54 60 38" {...pen(INK, 8)} />
      <circle cx="33" cy="44" r="8" fill={INK} />
      <circle cx="60" cy="34" r="8" fill={INK} />
      <circle cx="62" cy="110" r="10" fill={INK} />
      <path d="M46 134 Q56 148 72 142" {...pen(INK, 8)} />
    </>
  ),
  // steaming
  temper: (
    <>
      <g fill={WHITE} {...line}>
        <path d="M34 74 Q4 82 6 58 Q-2 38 18 36 Q22 16 42 26 Q58 30 52 50 Z" />
        <path d="M166 74 Q196 82 194 58 Q202 38 182 36 Q178 16 158 26 Q142 30 148 50 Z" />
      </g>
      <circle cx="100" cy="112" r="76" fill="#f03a2e" {...line} />
      <path d="M52 78 L90 100 M148 78 L110 100" {...pen(INK, 13)} />
      <circle cx="74" cy="110" r="11" fill={INK} />
      <circle cx="126" cy="110" r="11" fill={INK} />
      <rect x="62" y="134" width="76" height="30" rx="8" fill={WHITE} {...line} />
      <path d="M66 149 H134 M86 138 V160 M112 138 V160" {...pen(INK, 6)} />
    </>
  ),
  // an owl
  'late-night': (
    <>
      <path d="M36 28 L68 40 Q100 30 132 40 L164 28 Q170 60 166 110 Q162 182 100 186 Q38 182 34 110 Q30 60 36 28 Z" fill="#9a6238" {...line} />
      <path d="M66 126 Q100 108 134 126 Q134 170 100 176 Q66 170 66 126 Z" fill={CREAM} />
      <path d="M86 138 L94 146 L102 138 L110 146 M90 158 L98 166 L106 158" {...pen(BROWN, 6)} />
      <g fill={GOLD} {...line}>
        <circle cx="68" cy="82" r="31" />
        <circle cx="132" cy="82" r="31" />
      </g>
      <circle cx="68" cy="82" r="15" fill={INK} />
      <circle cx="132" cy="82" r="15" fill={INK} />
      <circle cx="73" cy="76" r="5" fill={WHITE} />
      <circle cx="137" cy="76" r="5" fill={WHITE} />
      <path d="M86 98 H114 L100 124 Z" fill="#f07a1c" {...line} strokeWidth={6} />
    </>
  ),
  generic: (
    <>
      <path d="M62 70 Q62 28 102 28 Q144 30 144 68 Q144 92 118 104 Q104 112 104 130" {...pen(INK, 46)} />
      <circle cx="104" cy="168" r="23" fill={INK} />
      <path d="M62 70 Q62 28 102 28 Q144 30 144 68 Q144 92 118 104 Q104 112 104 130" {...pen(GOLD, 28)} />
      <circle cx="104" cy="168" r="14" fill={GOLD} />
    </>
  ),
  // the misspellings slide's trophy, engraved by its winner
  spelling: (
    <>
      <path d="M46 40 H14 Q12 92 58 98 M154 40 H186 Q188 92 142 98" {...pen(INK, 24)} />
      <path d="M46 40 H14 Q12 92 58 98 M154 40 H186 Q188 92 142 98" {...pen(GOLD, 9)} />
      <path d="M86 116 H114 V154 H86 Z" fill="#f09a1c" {...line} />
      <path d="M36 18 H164 V68 Q160 126 100 130 Q40 126 36 68 Z" fill={GOLD} {...line} />
      <Letters x={100} y={83} size={56} fill={INK}>
        1ts
      </Letters>
      <rect x="54" y="150" width="92" height="34" rx="6" fill={BROWN} {...line} />
    </>
  ),
};

export function BadgeIcon({ id, className = '' }: { id: BadgeIconId; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" className={className}>
      {ART[id]}
    </svg>
  );
}
