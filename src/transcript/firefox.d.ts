/** Firefox-specific content script globals (Xray vision). */
declare global {
  interface Window {
    /** Access to the page's JS objects (Firefox only). */
    wrappedJSObject?: Record<string, unknown>;
  }
  /** `content.fetch` sends requests in the page's context (the page's cookies and origin). */
  const content: { fetch: typeof fetch } | undefined;
}

export {};
