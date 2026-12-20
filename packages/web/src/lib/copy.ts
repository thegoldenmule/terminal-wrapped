/**
 * The page's own words: chrome strings and the frame copy the web app owns. Story beats, offenses,
 * personas and sightings come from the CLI and are rendered as given. Pure; no imports.
 *
 * The voice is sarcastic everywhere a user can read it. Accessibility text (aria labels, the
 * "Slide 3 of 14" announcement) stays plain.
 */

export const COPY = {
  loading: 'Pulling up your year. Brace.',
  loadErrorTitle: "Couldn't load your stats.",
  loadError: "Try again; it's not you this time.",
  seeAll: 'Show me the damage',
  allTitle: 'The full damage.',
  back: 'Back to the slideshow',
  close: "I've seen enough",
  brag: 'Brag about this',
  forExample: 'For example',
  also: 'Also:',
  noGitHubTitle: 'Nothing to make fun of yet.',
  noGitHubRun: 'Run',
  noGitHubAfter: 'and come back.',
  noGitHubClaude: 'Claude kept notes anyway. Keep tapping.',
  introLineYear: "We read the whole year. You weren't careful.",
  introLinePeriod: "We read the whole thing. You weren't careful.",
  start: "Let's get this over with",
  hide: 'I never typed that.',
  showHidden: (n: number) => `Fine. Bring them back (${n}).`,
  allHiddenTitle: 'You hid every note. Claude still remembers.',
  claudeTyping: 'Claude is typing…',
  saidLabel: 'You, to Claude:',
  didLabel: 'You, on GitHub:',
  moreNotes: 'Claude also wrote down',
  plaqueEyebrow: 'Employee of the month',
  plaqueKicker: 'Never asked for a raise. Never asked what you were doing.',
  revealEyebrow: 'After careful review, HR has classified you as…',
  sideOf: 'with a side of',
  resolution: "New Year's resolution:",
  shareEyebrow: 'Go on. Show people.',
  cleanTitle: 'Nothing to report.',
  cleanKicker: "That's the most suspicious thing on here.",
  sampleNote: 'From what GitHub let us read. It was plenty.',
  lastSlide: (n: number) => `${n} / ${n}. You made it.`,
} as const;

/** "This is @x's year. You're only looking." */
export function notViewerLine(login: string): string {
  return `This is @${login}'s year. You're only looking.`;
}

/** "Runner-up: @x", or "Runner-up: you" without a login. */
export function runnerUp(login: string | undefined): string {
  return login ? `Runner-up: @${login}` : 'Runner-up: you';
}

/** "Claude kept notes. Anything before Jun 2, Claude has mercifully forgotten." */
export function claudeEyebrow(from: string): string {
  return `Claude kept notes. Anything before ${from}, Claude has mercifully forgotten.`;
}

/** The score badge's kicker, by band (same bands as the CLI's shame labels). */
export function scoreKicker(score: number): string {
  if (score < 15) return 'Either flawless or very careful.';
  if (score < 40) return 'Chaos, but it puts things in the calendar.';
  if (score < 70) return 'Impressive. In the bad way.';
  return 'Top marks. Wrong exam.';
}

/** "84/100 · Legendary Disaster" */
export function scoreBadge(score: number, label: string): string {
  return `${Math.round(score)}/100 · ${label}`;
}

/**
 * Callbacks that may appear on the reveal: none that comment on quiet days or gaps, at most two.
 */
const QUIET = /unexplained|silen|quiet|grass|other [\d,]+ days|days off/i;
export function revealCallbacks(callbacks: string[]): string[] {
  return callbacks.filter((c) => !QUIET.test(c)).slice(0, 2);
}

/** Same filter, no cap: for the See everything page. */
export function safeCallbacks(callbacks: string[]): string[] {
  return callbacks.filter((c) => !QUIET.test(c));
}
