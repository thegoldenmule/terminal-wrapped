/**
 * Tombstones for abandoned projects (Claude) and ghost-town repos (GitHub).
 */

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { SourceId } from '../../api/types';
import { SOURCE_STYLES } from '../../lib/styles';
import { MaybeLink } from './MaybeLink';

export interface Tombstone {
  key: string;
  name: string;
  epitaph: string;
  lifespan?: string;
  href?: string;
}

export interface GraveyardProps {
  tombstones: Tombstone[];
  source: SourceId;
  footer?: ReactNode;
  /** default 6 */
  max?: number;
}

export function Graveyard({ tombstones, source, footer, max = 6 }: GraveyardProps) {
  const shown = tombstones.slice(0, max);
  const buried = tombstones.length - shown.length;
  const ring = SOURCE_STYLES[source].ring;

  return (
    <div>
      <ul className="grid grid-cols-2 gap-6 md:grid-cols-3" aria-label="Abandoned projects">
        {shown.map((t, i) => (
          <motion.li
            key={t.key}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: 'easeOut', delay: i * 0.12 }}
          >
            <div className={i % 2 === 0 ? 'rotate-[-1.5deg]' : 'rotate-[1.5deg]'}>
              <div className="flex min-h-40 flex-col items-center gap-1.5 rounded-t-[2.5rem] border border-slate-600 bg-slate-800 px-4 pb-4 pt-6 text-center">
                <span className="text-xs tracking-[0.3em] text-slate-400">R.I.P.</span>
                <MaybeLink
                  href={t.href}
                  className="font-mono text-slate-100 break-all"
                  linkClassName={ring}
                >
                  {t.name}
                </MaybeLink>
                {t.lifespan && <span className="text-xs text-slate-400">{t.lifespan}</span>}
                <span className="text-xs italic text-slate-300">{t.epitaph}</span>
              </div>
              <div className="h-2 rounded-b border-t border-emerald-800/60 bg-emerald-950/70" aria-hidden="true" />
            </div>
          </motion.li>
        ))}
      </ul>
      {buried > 0 && (
        <p className="mt-4 text-center text-sm text-slate-400">
          + {buried} more buried here.
        </p>
      )}
      {footer && <div className="mt-6 text-center text-sm text-slate-400">{footer}</div>}
    </div>
  );
}
