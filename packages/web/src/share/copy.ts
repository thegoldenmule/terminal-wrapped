/**
 * Every word the share section shows that isn't on a card (sarcastic-deck §3). Pure; no imports,
 * so the tests can check it.
 */

export const SHARE_COPY = {
  download: 'Save image',
  copyText: 'Copy the humblebrag',
  // the status line under the buttons: each fits on one line of a phone
  saved: "Saved. It's out of your hands now.",
  saveFailed: "Couldn't make the image. Try again.",
  copied: 'Copied. No take-backs.',
  copyFailed: "Couldn't copy it. Save the image instead.",
} as const;
