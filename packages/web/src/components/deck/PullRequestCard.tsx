/**
 * A GitHub pull request, light theme, for the blink-merge slide: repo, title and number, the purple
 * Merged badge, and a two-step timeline. It pops in once the slide's text has landed; its space is
 * there from the start, so nothing moves. Reduced motion: there from the start.
 */

import { motion, useReducedMotion, type Variants } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PR_COLOURS, type PullRequestCardData } from '../../lib/pullRequestCard';
import { BleepedText } from '../text/BleepedText';

const TILT = 1.5;
/** After the slide's own stagger (SlideFrame) has played out. */
const DELAY_S = 1.1;

const CARD: Variants = {
  hidden: { opacity: 0, scale: 0.5, y: 40, rotate: -7 },
  show: {
    opacity: 1,
    scale: 1,
    y: 0,
    rotate: TILT,
    transition: { type: 'spring', stiffness: 380, damping: 17, delay: DELAY_S, opacity: { duration: 0.12, delay: DELAY_S } },
  },
};

/** The slide's colour variables, repointed at GitHub's, so `text-muted`, `.focus-ring` and Bleep fit the card. */
const VARS = {
  '--bg': PR_COLOURS.bg,
  '--fg': PR_COLOURS.fg,
  '--muted': PR_COLOURS.muted,
  '--line': PR_COLOURS.line,
  '--pr-link': PR_COLOURS.link,
} as CSSProperties;

const ICONS = {
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
  opened:
    'M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z',
  merged:
    'M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z',
} as const;

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" className="shrink-0">
      <path fillRule="evenodd" d={ICONS[name]} />
    </svg>
  );
}

function Step({ icon, disc, colour, children }: { icon: keyof typeof ICONS; disc: string; colour: string; children: ReactNode }) {
  return (
    <li className="relative flex items-center gap-3">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2"
        style={{ backgroundColor: disc, color: colour, borderColor: PR_COLOURS.bg }}
      >
        <Icon name={icon} />
      </span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** Is the clamped title cut off? The number is its last word, so then the number is what is missing. */
function useCut() {
  const ref = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, cut };
}

export function PullRequestCard({ pr, className = '' }: { pr: PullRequestCardData; className?: string }) {
  const reduce = useReducedMotion();
  // Not clickable before it is there: a tap on the empty space should still turn the slide.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArrived(true), DELAY_S * 1000);
    return () => clearTimeout(t);
  }, []);
  const { ref: titleRef, cut } = useCut();
  // The clamp only hides the overflow: a screen reader still gets the whole title and the number.
  const title = (
    <>
      <span className="font-semibold">
        <BleepedText text={pr.title} />
      </span>
      {pr.number && <span className="font-light text-muted"> {pr.number}</span>}
    </>
  );
  return (
    <motion.article
      aria-label="Pull request"
      data-pr-card
      variants={reduce ? undefined : CARD}
      className={`w-full max-w-[29rem] rounded-md border border-line bg-bg p-4 text-sm leading-normal text-fg shadow-[0_12px_32px_rgba(31,35,40,0.28)] sm:p-5 ${reduce || arrived ? '' : 'pointer-events-none'} ${className}`}
      style={reduce ? { ...VARS, rotate: TILT } : VARS}
    >
      <p className="flex min-w-0 items-center gap-2 text-xs text-muted">
        <Icon name="repo" />
        <span className="flex min-w-0 gap-1">
          <span className="min-w-0 truncate font-semibold">{pr.repo}</span>
          {cut && pr.number && <span aria-hidden="true">{pr.number}</span>}
        </span>
        {pr.private && (
          <span className="rounded-sm border border-line px-1 text-[10px] font-bold uppercase tracking-[0.2em]">Private</span>
        )}
      </p>
      <p ref={titleRef} className="mt-2 line-clamp-2 break-words text-xl leading-[1.3] sm:text-2xl sm:leading-[1.25]">
        {pr.url ? (
          <a
            href={pr.url}
            target="_blank"
            rel="noreferrer"
            className="focus-ring rounded-sm decoration-1 underline-offset-4 hover:text-[color:var(--pr-link)] hover:underline"
          >
            {title}
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        ) : (
          title
        )}
      </p>
      <p className="mt-3">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium leading-5"
          style={{ backgroundColor: PR_COLOURS.merged, color: PR_COLOURS.onMerged }}
        >
          <Icon name="merged" />
          Merged
        </span>
      </p>
      <div className="relative mt-3 border-t border-line pt-3 sm:mt-4 sm:pt-4">
        <span aria-hidden="true" className="absolute bottom-4 left-[15px] top-6 w-0.5 bg-line" />
        <ol className="space-y-2.5">
          <Step icon="opened" disc={PR_COLOURS.disc} colour={PR_COLOURS.muted}>
            {pr.timeline.opened}
          </Step>
          <Step icon="merged" disc={PR_COLOURS.merged} colour={PR_COLOURS.onMerged}>
            <span className="font-semibold">{pr.timeline.merged}</span>
          </Step>
        </ol>
      </div>
    </motion.article>
  );
}
