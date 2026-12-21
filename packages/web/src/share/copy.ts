/**
 * Every word the share section shows that isn't in a picture (sarcastic-deck §3). Pure; no imports,
 * so the tests can check it.
 */

export const SHARE_COPY = {
  download: 'Save image',
  copyImage: 'Copy image',
  copyText: 'Copy the humblebrag',
  // the status line under the buttons: each fits on one line of a phone
  saved: "Saved. It's out of your hands now.",
  saveFailed: "Couldn't make the image. Try again.",
  imageCopied: 'Image copied. Paste responsibly.',
  imageCopyFailed: "Couldn't copy it. Save the image instead.",
  copied: 'Copied. No take-backs.',
  copyFailed: "Couldn't copy it. Save the image instead.",
  /** the slide wouldn't become an image, so its card is shown */
  standIn: 'Your browser is camera-shy. Here is a card.',
} as const;
