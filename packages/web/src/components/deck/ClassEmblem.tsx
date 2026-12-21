/** The game card's art: one bold, flat drawing per class. Decorative; the class name says the rest. */

import type { ReactNode } from 'react';
import type { EmblemId } from '../../lib/gameCard';

const INK = '#0c0c10';
const CREAM = '#fff4df';
const GOLD = '#ffc933';
const STEEL = '#c5c8d8';
const RED = '#e3203f';
const SKIN = '#f0bd8c';
const NAVY = '#26305e';

const line = { stroke: INK, strokeWidth: 6, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
/** a stroke with no fill */
const pen = (stroke: string, strokeWidth: number) =>
  ({ fill: 'none', stroke, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

const ART: Record<EmblemId, ReactNode> = {
  // hat pulled low, bandana up
  outlaw: (
    <>
      <rect x="60" y="78" width="80" height="86" rx="34" fill={SKIN} {...line} />
      <path d="M72 104 L93 112 M128 104 L107 112" {...pen(INK, 8)} />
      <circle cx="85" cy="119" r="5" fill={INK} />
      <circle cx="115" cy="119" r="5" fill={INK} />
      <path d="M52 124 Q100 140 148 124 L144 152 Q126 186 100 197 Q74 186 56 152 Z" fill={CREAM} {...line} />
      <g fill={RED}>
        <circle cx="76" cy="146" r="5.5" />
        <circle cx="100" cy="151" r="5.5" />
        <circle cx="124" cy="146" r="5.5" />
        <circle cx="88" cy="167" r="5.5" />
        <circle cx="112" cy="167" r="5.5" />
      </g>
      <path d="M52 86 Q48 26 76 16 Q100 32 124 16 Q152 26 148 86 Z" fill="#6b3d22" {...line} />
      <path d="M50 70 Q100 86 150 70 L149 88 Q100 102 51 88 Z" fill={GOLD} {...line} />
      <path d="M6 72 Q24 60 48 80 Q100 100 152 80 Q176 60 194 72 Q178 110 100 108 Q22 110 6 72 Z" fill="#8a5230" {...line} />
    </>
  ),
  // the repo's headstone, its branch engraved, and the shovel still in use
  undertaker: (
    <>
      <path d="M38 172 V82 a54 54 0 0 1 108 0 V172 Z" fill={STEEL} {...line} />
      <path d="M52 168 V84 a40 40 0 0 1 26 -37" {...pen('#ffffff', 6)} />
      <path d="M80 142 V84 M80 122 Q80 106 106 104 V92" {...pen(INK, 7)} />
      <g fill={CREAM} {...line}>
        <circle cx="80" cy="78" r="10" />
        <circle cx="80" cy="144" r="10" />
        <circle cx="106" cy="86" r="10" />
      </g>
      <g transform="rotate(16 160 110)">
        <rect x="153" y="38" width="13" height="96" fill="#b9793f" {...line} />
        <path d="M142 38 V20 H177 V38 Z" fill="none" stroke={INK} strokeWidth="20" strokeLinejoin="round" />
        <path d="M142 38 V20 H177 V38 Z" fill="none" stroke={GOLD} strokeWidth="8" strokeLinejoin="round" />
        <path d="M138 126 H181 V156 Q178 180 159.500 190 Q141 180 138 156 Z" fill="#e6e8f2" {...line} />
      </g>
      <path d="M8 190 Q22 160 58 166 Q78 148 108 164 Q150 158 192 190 Z" fill="#5b3820" {...line} />
    </>
  ),
  'rubber-stamp': (
    <>
      <rect x="30" y="152" width="140" height="42" rx="8" fill={CREAM} {...line} transform="rotate(-5 100 172)" />
      <path d="M78 171 L94 185 L128 156" {...pen(RED, 11)} />
      <g transform="rotate(9 100 80)">
        <path d="M84 58 H116 L124 104 H76 Z" fill="#8a5230" {...line} />
        <circle cx="100" cy="34" r="30" fill="#b9793f" {...line} />
        <path d="M84 30 Q88 16 102 15" {...pen(CREAM, 6)} />
        <path d="M54 100 H146 Q154 100 154 108 V126 H46 V108 Q46 100 54 100 Z" fill={NAVY} {...line} />
        <rect x="42" y="125" width="116" height="15" rx="4" fill={RED} {...line} />
      </g>
    </>
  ),
  // one unread notification, and it stays that way
  ghost: (
    <>
      <path
        d="M36 184 V92 a64 64 0 0 1 128 0 V184 Q153 194 143 182 Q132 168 121 182 Q111 194 100 182 Q89 168 79 182 Q68 194 57 182 Q47 172 36 184 Z"
        fill="#ffffff"
        {...line}
      />
      <ellipse cx="80" cy="92" rx="10" ry="15" fill={INK} />
      <ellipse cx="118" cy="92" rx="10" ry="15" fill={INK} />
      <circle cx="84" cy="86" r="4" fill="#ffffff" />
      <circle cx="122" cy="86" r="4" fill="#ffffff" />
      <ellipse cx="99" cy="126" rx="9" ry="11" fill={INK} />
      <circle cx="158" cy="40" r="27" fill={RED} {...line} />
      <path d="M150 33 L160 26 V55" {...pen('#ffffff', 8)} />
    </>
  ),
  // the fire is wearing the helmet
  arsonist: (
    <>
      <path
        d="M100 198 C40 198 8 160 18 112 C22 90 32 78 26 48 C44 56 54 68 58 84 C66 62 64 38 54 14 C84 24 96 40 100 60 C104 40 116 24 146 14 C136 38 134 62 142 84 C146 68 156 56 174 48 C168 78 178 90 182 112 C192 160 160 198 100 198 Z"
        fill={RED}
        {...line}
      />
      <path d="M100 189 C62 189 42 166 46 138 C50 118 72 112 100 112 C128 112 150 118 154 138 C158 166 138 189 100 189 Z" fill={GOLD} />
      <path d="M70 130 L89 138 M130 130 L111 138" {...pen(INK, 7)} />
      <circle cx="81" cy="149" r="6.5" fill={INK} />
      <circle cx="119" cy="149" r="6.5" fill={INK} />
      <path d="M78 166 Q100 184 122 166" {...pen(INK, 7)} />
      <path d="M56 106 Q54 50 100 47 Q146 50 144 106 Z" fill={CREAM} {...line} />
      <path d="M36 113 Q48 98 100 98 Q152 98 164 113 Q152 125 100 122 Q48 125 36 113 Z" fill={CREAM} {...line} />
      <path d="M83 62 H117 V82 Q114 97 100 104 Q86 97 83 82 Z" fill={STEEL} {...line} />
    </>
  ),
  // a statement, struck out, walking it back
  retraction: (
    <>
      <path d="M80 132 L62 178 H40 M124 132 L136 178 H114" {...pen(INK, 11)} />
      <path d="M40 184 H66 M114 184 H140" {...pen(INK, 14)} />
      <path d="M44 24 H156 Q178 24 178 46 V112 Q178 134 156 134 H150 L166 162 L118 134 H44 Q22 134 22 112 V46 Q22 24 44 24 Z" fill="#ffffff" {...line} />
      <path d="M46 56 H152 M46 80 H140 M46 104 H112" {...pen('#9aa0b8', 11)} />
      <path d="M36 62 L162 50 M36 86 L152 74 M36 109 L124 99" {...pen(RED, 7)} />
    </>
  ),
  // middle management, in a tie
  'robot-manager': (
    <>
      <path d="M18 196 Q20 142 72 138 H128 Q180 142 182 196 Z" fill={NAVY} {...line} />
      <path d="M72 138 L100 184 L128 138 Z" fill="#ffffff" {...line} />
      <path d="M90 142 H110 L106 156 L115 188 L100 197 L85 188 L94 156 Z" fill={RED} {...line} />
      <path d="M100 40 V22" {...pen(INK, 7)} />
      <circle cx="100" cy="16" r="10" fill={RED} {...line} />
      <rect x="32" y="66" width="20" height="34" rx="6" fill={GOLD} {...line} />
      <rect x="148" y="66" width="20" height="34" rx="6" fill={GOLD} {...line} />
      <rect x="46" y="38" width="108" height="94" rx="18" fill={STEEL} {...line} />
      <rect x="60" y="56" width="80" height="34" rx="14" fill={INK} />
      <circle cx="80" cy="73" r="9" fill="#5cf2ff" />
      <circle cx="120" cy="73" r="9" fill="#5cf2ff" />
      <path d="M74 110 H126 M87 104 V116 M100 104 V116 M113 104 V116" {...pen(INK, 6)} />
    </>
  ),
  // a feather quill, and very little to show for it
  'commit-poet': (
    <>
      <rect x="22" y="70" width="112" height="122" rx="8" fill={CREAM} {...line} transform="rotate(-7 78 131)" />
      <path d="M42 112 L112 103" {...pen('#c9b893', 9)} />
      <path d="M46 154 Q54 138 62 152 T78 150 T92 148" {...pen(INK, 7)} />
      <path d="M98 146 L122 92" {...pen(INK, 9)} />
      <path d="M116 112 Q92 74 128 40 Q154 14 190 8 Q194 52 172 84 Q152 112 116 112 Z" fill="#ffffff" {...line} />
      <path d="M118 108 Q142 66 176 26" {...pen(INK, 6)} />
      <path d="M134 82 L122 66 M150 60 L138 44 M138 78 L160 80 M154 56 L176 56" {...pen(INK, 5)} />
    </>
  ),
  vampire: (
    <>
      <path d="M14 66 Q44 92 52 130 H148 Q156 92 186 66 Q194 136 164 196 H36 Q6 136 14 66 Z" fill={RED} {...line} />
      <path d="M60 148 L100 194 L140 148 Z" fill="#ffffff" {...line} />
      <path d="M84 176 L100 184 L116 176 V194 L100 187 L84 194 Z" fill={INK} />
      <path d="M44 72 L30 58 V92 L48 104 Z M156 72 L170 58 V92 L152 104 Z" fill="#dfe6d8" {...line} />
      <path d="M44 62 Q44 14 100 14 Q156 14 156 62 V100 Q152 142 100 160 Q48 142 44 100 Z" fill="#eef3e8" {...line} />
      <path d="M44 72 Q38 10 100 10 Q162 10 156 72 Q146 46 126 44 Q110 46 100 70 Q90 46 74 44 Q54 46 44 72 Z" fill={INK} {...line} />
      <path d="M64 78 L88 86 M136 78 L112 86" {...pen(INK, 7)} />
      <circle cx="78" cy="96" r="7" fill={RED} />
      <circle cx="122" cy="96" r="7" fill={RED} />
      <path d="M70 120 Q100 134 130 120" {...pen(INK, 7)} />
      <path d="M80 126 L86 144 L93 129 Z M120 126 L114 144 L107 129 Z" fill="#ffffff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    </>
  ),
  // a bar of soap with a halo
  clean: (
    <>
      <ellipse cx="100" cy="34" rx="52" ry="15" {...pen(INK, 20)} />
      <ellipse cx="100" cy="34" rx="52" ry="15" {...pen(GOLD, 9)} />
      <rect x="22" y="82" width="156" height="92" rx="40" fill="#ff9ecb" {...line} />
      <path d="M48 104 Q58 94 76 94" {...pen('#ffffff', 8)} />
      <path d="M74 118 Q82 108 90 118 M110 118 Q118 108 126 118" {...pen(INK, 7)} />
      <path d="M84 138 Q100 152 116 138" {...pen(INK, 7)} />
      <g fill="#ffffff" {...line}>
        <circle cx="40" cy="168" r="21" />
        <circle cx="72" cy="180" r="15" />
        <circle cx="164" cy="166" r="24" />
        <circle cx="132" cy="181" r="14" />
        <circle cx="176" cy="66" r="11" />
        <circle cx="22" cy="72" r="8" />
      </g>
    </>
  ),
  generic: (
    <>
      <path d="M100 10 L176 38 V96 Q172 160 100 192 Q28 160 24 96 V38 Z" fill={NAVY} {...line} />
      <path d="M100 28 L160 50 V96 Q156 146 100 173 Z" fill="#3a4684" />
      <path d="M72 78 Q74 50 101 50 Q130 52 130 78 Q130 96 100 106 V120" {...pen(GOLD, 17)} />
      <circle cx="100" cy="146" r="11" fill={GOLD} />
    </>
  ),
};

export function ClassEmblem({ id, className = '' }: { id: EmblemId; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 204" className={className}>
      {ART[id]}
    </svg>
  );
}
