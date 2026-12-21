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
  brag: 'Brag about this',
  also: 'Also:',
  noGitHubTitle: 'Nothing to make fun of yet.',
  noGitHubRun: 'Run',
  noGitHubAfter: 'and come back.',
  noGitHubClaude: 'Claude kept notes anyway. Keep tapping.',
  introLineYear: "We read the whole year. You weren't careful.",
  introLinePeriod: "We read the whole thing. You weren't careful.",
  start: 'Review self-worth',
  claudeTyping: 'Claude is typing…',
  /** The Trained Human only: the line between the title and the terminal. */
  trainedHumanLine: "You are Claude's favorite tool call.",
  /** The misspellings slide: the title and the line under it. */
  misspellingsTitle: "Don't worry.",
  misspellingsLine: 'Daddy Claude will handhold your slowly dulling mind.',
  /** Read out in place of the word cloud. */
  misspellingsAlt: 'Words you misspelled:',
  /** Above the word cloud: where its words came from. */
  misspellingsSource: 'From your Claude transcripts',
  /** The achievement on the misspellings slide. The misspelling is the joke, on purpose: don't correct it. */
  achievementUnlocked: 'Acheivement Unlokced',
  /** What it is for. The hyphen is on purpose too. */
  achievementName: '#1 spell-ist',
  /** The blink-merge solo's award title, above the beat's headline. */
  blinkTitle: 'Your most thorough review',
  /**
   * The Vibe Coding Best Practices sheet's title, the big line beside it, and the slide's plain-text
   * heading. `year` is the wrapped year (`meta.period.label`), as in the deck header.
   */
  practicesTitle: (year: string) => `${year} Vibe Coding Best Practices`,
  practicesPunchline: 'Fully compliant.',
  practicesHeading: (year: string) => `${year} vibe coding best practices: fully compliant.`,
  revealEyebrow: 'After careful review, HR has classified you as…',
  sideOf: 'with a side of',
  resolution: "New Year's resolution:",
  /** The badge side of The Reveal's card: the line under its title, and the button that turns the card back. */
  badgesHint: 'Pick one to see what you did.',
  badgesBack: 'Back to your class',
  /** Never on screen: the Share slide's plain-text heading. */
  shareHeading: 'Your share card',
  cleanTitle: 'Nothing to report.',
  cleanKicker: "That's the most suspicious thing on here.",
  sampleNote: 'From what GitHub let us read. It was plenty.',
  lastSlide: (n: number) => `${n} / ${n}. You made it.`,
} as const;

/** "This is @x's year. You're only looking." */
export function notViewerLine(login: string): string {
  return `This is @${login}'s year. You're only looking.`;
}

/** "Claude kept notes. Anything before Jun 2, Claude has mercifully forgotten." */
export function claudeEyebrow(from: string): string {
  return `Claude kept notes. Anything before ${from}, Claude has mercifully forgotten.`;
}

/** The Reveal's plain-text heading; what the slide shows is a card. */
export function revealHeading(persona: string): string {
  return `Your class: ${persona}`;
}

/** The badge side's plain-text heading: "Your 17 badges". */
export function badgesHeading(n: number): string {
  return `Your ${n} ${n === 1 ? 'badge' : 'badges'}`;
}

/** The button that turns The Reveal's card over: "17 badges earned". */
export function badgesButton(n: number): string {
  return `${n} ${n === 1 ? 'badge' : 'badges'} earned`;
}

/** The line under See everything's score meter, by band (same bands as the CLI's shame labels). */
export function scoreKicker(score: number): string {
  if (score < 15) return 'Either flawless or very careful.';
  if (score < 40) return 'Chaos, but it puts things in the calendar.';
  if (score < 70) return 'Impressive. In the bad way.';
  return 'Top marks. Wrong exam.';
}

/** Callbacks never shown: those about quiet days or gaps, and the co-author one (no slide sets it up). */
const UNSHOWN = /unexplained|silen|quiet|grass|other [\d,]+ days|days off|declined to comment/i;

/** The callbacks See everything may show; no slide shows any. */
export function safeCallbacks(callbacks: string[]): string[] {
  return callbacks.filter((c) => !UNSHOWN.test(c));
}
