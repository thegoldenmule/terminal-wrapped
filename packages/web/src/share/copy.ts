/**
 * Every word the share section shows that isn't on a card (sarcastic-deck §3). Pure; no imports,
 * so the tests can check it.
 */

/** sarcastic-deck §3. The heading and intro don't repeat the Share slide's eyebrow ("Go on. Show people."). */
export const SHARE_COPY = {
  heading: 'Choose your exposure',
  intro: 'Cards never name a repo, and your @handle and quotes stay off. Plausible deniability comes standard.',
  cardLegend: 'Pick a card',
  offenseLegend: 'Which lowlight',
  addLegend: 'Make it personal',
  handle: 'Sign it (brave)',
  quote: 'Add one quote (braver)',
  download: 'Save image',
  copyImage: 'Copy image',
  copyText: 'Copy the humblebrag',
  copied: 'Copied. No take-backs.',
  /** the status line after copying; the button itself says `copied` */
  copiedStatus: 'The humblebrag is on your clipboard. Paste it somewhere public.',
  saved: (file: string) => `Saved ${file}. It's out of your hands now.`,
  saveFailed: "Couldn't make the image. Try again.",
  imageCopied: 'Image copied. Paste responsibly.',
  imageCopyFailed: "Couldn't copy the image. Use Save image instead.",
  noClipboard: "No clipboard access. The text is below; copy it the old-fashioned way.",
  copyByHand: 'Copy it yourself. We believe in you.',
} as const;
