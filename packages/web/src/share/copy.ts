/**
 * Every word the share section shows that isn't in a picture (sarcastic-deck §3). Pure; no imports,
 * so the tests can check it.
 */

export const SHARE_COPY = {
  download: 'Save image',
  copyImage: 'Copy image',
  copyText: 'Copy the humblebrag',
  slideshow: 'LinkedIn slideshow',
  // the status line under the buttons: each fits on one line of a phone
  saved: "Saved. It's out of your hands now.",
  saveFailed: "Couldn't make the image. Try again.",
  imageCopied: 'Image copied. Paste responsibly.',
  imageCopyFailed: "Couldn't copy it. Save the image instead.",
  copied: 'Copied. No take-backs.',
  copyFailed: "Couldn't copy it. Save the image instead.",
  slideshowSaved: 'Saved.',
  /** after either "Saved": LinkedIn has no link that attaches a file, so this is up to them */
  slideshowNext: 'Start a post, choose "Add a document", pick the file, regret nothing.',
  openLinkedIn: 'Open LinkedIn',
  slideshowFailed: "Couldn't make the slideshow. LinkedIn got lucky. Try again.",
  /** the slide wouldn't become an image, so its card is shown */
  standIn: 'Your browser is camera-shy. Here is a card.',
} as const;

/** On the slideshow button while it works. */
export function slideshowProgress(page: number, of: number): string {
  return `Slide ${page} of ${of}…`;
}

/** In place of "Saved." when some slides are not in the file. */
export function savedWithout(missing: number): string {
  return `Saved, minus ${missing} ${missing === 1 ? 'slide' : 'slides'} your browser wouldn't draw.`;
}
