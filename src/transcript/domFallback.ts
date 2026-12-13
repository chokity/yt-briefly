import { SELECTORS, queryAllFirst, queryFirst } from "../content/selectors";
import { type Segment, parseTimestamp } from "../shared/time";
import { cleanSegments } from "./parse";

const VISIBILITY_ATTR: string = "visibility";
const EXPANDED: string = "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED";
const HIDDEN: string = "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN";

function sleep(ms: number): Promise<void> {
  return new Promise<void>((resolve: () => void): void => {
    setTimeout(resolve, ms);
  });
}

async function waitForSegments(timeoutMs: number): Promise<HTMLElement[]> {
  const deadline: number = Date.now() + timeoutMs;
  let previousCount: number = -1;
  while (Date.now() < deadline) {
    const segments: HTMLElement[] = queryAllFirst(document, SELECTORS.transcriptSegment);
    // Wait until the count is stable (YouTube loads segments lazily).
    if (segments.length > 0 && segments.length === previousCount) {
      return segments;
    }
    previousCount = segments.length;
    await sleep(400);
  }
  return queryAllFirst(document, SELECTORS.transcriptSegment);
}

function expandedPanels(): Set<Element> {
  const panels: Element[] = Array.from(document.querySelectorAll(SELECTORS.engagementPanel.join(",")));
  return new Set<Element>(panels.filter((p: Element): boolean => p.getAttribute(VISIBILITY_ATTR) === EXPANDED));
}

/** Reads time and text of a segment element. If the time is missing, the previous one is used. */
function readSegment(el: HTMLElement, previousStart: number): Segment {
  const timeText: string = queryFirst(el, SELECTORS.transcriptSegmentTime)?.textContent ?? "";
  const start: number = parseTimestamp(timeText) ?? previousStart;
  const text: string = queryFirst(el, SELECTORS.transcriptSegmentText)?.textContent ?? "";
  return { start, text };
}

/**
 * Fallback: opens the transcript panel of the YouTube UI, reads the segments with their timestamps
 * and closes the panel again (if it was closed before). Returns [] if nothing was found.
 */
export async function readTranscriptFromDom(): Promise<Segment[]> {
  let button: HTMLElement | null = queryFirst(document, SELECTORS.showTranscriptButton);
  if (button === null) {
    queryFirst(document, SELECTORS.expandDescription)?.click();
    await sleep(300);
    button = queryFirst(document, SELECTORS.showTranscriptButton);
  }
  if (button === null) {
    return [];
  }
  const openBefore: Set<Element> = expandedPanels();
  button.click();
  const elements: HTMLElement[] = await waitForSegments(10_000);
  const segments: Segment[] = [];
  let previousStart: number = 0;
  for (const el of elements) {
    const seg: Segment = readSegment(el, previousStart);
    previousStart = seg.start;
    segments.push(seg);
  }
  const panel: Element | null = elements[0]?.closest(SELECTORS.engagementPanel.join(",")) ?? null;
  if (panel !== null && !openBefore.has(panel)) {
    panel.setAttribute(VISIBILITY_ATTR, HIDDEN);
  }
  return cleanSegments(segments);
}
