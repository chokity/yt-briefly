/**
 * All YouTube DOM selectors in one place. If YouTube changes its markup,
 * only these lists need to be adjusted. The first match is used in each case.
 */
export const SELECTORS = {
  /** Element after which the button container is inserted. */
  anchor: ["ytd-watch-metadata #title", "#above-the-fold #title", "ytd-watch-metadata", "#info-contents"],
  /** Video title (fallback if the player response does not provide one). */
  title: ["ytd-watch-metadata #title h1", "h1.ytd-watch-metadata", "#title h1"],
  player: ["#movie_player"],
  /** "Show transcript" button in the video description. */
  showTranscriptButton: [
    "ytd-video-description-transcript-section-renderer button",
    "#primary-button ytd-button-renderer button[aria-label*='ranscript']",
  ],
  /** "Show more" of the description (makes the transcript button visible in the first place). */
  expandDescription: ["tp-yt-paper-button#expand", "#description-inline-expander #expand"],
  /** Container of a transcript segment (new and old panel markup). */
  transcriptSegment: ["transcript-segment-view-model", "ytd-transcript-segment-renderer"],
  /** Text within a segment. */
  transcriptSegmentText: ["span.ytAttributedStringHost", "[role='text']", ".segment-text"],
  /** Visible timestamp within a segment ("1:23"). */
  transcriptSegmentTime: [".ytwTranscriptSegmentViewModelTimestamp", ".segment-timestamp"],
  /** The player's <video> element (for jumping to timestamps). */
  video: ["#movie_player video", "video.html5-main-video"],
  /** Chapter entries (present in the DOM even when the chapter panel is closed). */
  chapterItem: [
    "ytd-engagement-panel-section-list-renderer[target-id='engagement-panel-macro-markers-description-chapters'] ytd-macro-markers-list-item-renderer",
  ],
  chapterTitle: [".macro-markers", "h3", "h4"],
  chapterTime: ["#time"],
  chapterLink: ["a#endpoint", "a"],
  /** Side panel container; the transcript panel is found via its segments. */
  engagementPanel: ["ytd-engagement-panel-section-list-renderer"],
} as const satisfies Record<string, readonly string[]>;

export function queryFirst(root: ParentNode, selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el: HTMLElement | null = root.querySelector<HTMLElement>(selector);
    if (el !== null) {
      return el;
    }
  }
  return null;
}

export function queryAllFirst(root: ParentNode, selectors: readonly string[]): HTMLElement[] {
  for (const selector of selectors) {
    const list: HTMLElement[] = Array.from(root.querySelectorAll<HTMLElement>(selector));
    if (list.length > 0) {
      return list;
    }
  }
  return [];
}

/** Waits until an element appears (MutationObserver, disconnected afterwards). */
export function waitForElement(selectors: readonly string[], timeoutMs: number): Promise<HTMLElement | null> {
  const existing: HTMLElement | null = queryFirst(document, selectors);
  if (existing !== null) {
    return Promise.resolve(existing);
  }
  return new Promise<HTMLElement | null>((resolve: (el: HTMLElement | null) => void): void => {
    const observer: MutationObserver = new MutationObserver((): void => {
      const el: HTMLElement | null = queryFirst(document, selectors);
      if (el !== null) {
        observer.disconnect();
        clearTimeout(timer);
        resolve(el);
      }
    });
    const timer: ReturnType<typeof setTimeout> = setTimeout((): void => {
      observer.disconnect();
      resolve(null);
    }, timeoutMs);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });
}
