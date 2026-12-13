import type Browser from "webextension-polyfill";

declare global {
  /** Firefox provides `browser` natively and promise-based. */
  const browser: Browser.Browser;
}

export {};
