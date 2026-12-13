import { normalizeChapters } from "../shared/chapters";
import { parseTimestamp } from "../shared/time";
import type { VideoChapter } from "../shared/types";
import { SELECTORS, queryAllFirst, queryFirst } from "./selectors";

/** Does the chapter link belong to the current video? (Guards against stale DOM after SPA navigation) */
function belongsTo(item: HTMLElement, videoId: string): boolean {
  const href: string | null = queryFirst(item, SELECTORS.chapterLink)?.getAttribute("href") ?? null;
  if (href === null) {
    return true;
  }
  return new URL(href, location.origin).searchParams.get("v") === videoId;
}

/** Reads the video's chapters from the DOM. Empty array if the video has no chapters. */
export function readVideoChapters(videoId: string): VideoChapter[] {
  const items: HTMLElement[] = queryAllFirst(document, SELECTORS.chapterItem);
  if (items.length === 0 || !items.every((item: HTMLElement): boolean => belongsTo(item, videoId))) {
    return [];
  }
  const raw: VideoChapter[] = [];
  for (const item of items) {
    const titleEl: HTMLElement | null = queryFirst(item, SELECTORS.chapterTitle);
    const title: string = titleEl?.getAttribute("title") ?? titleEl?.textContent ?? "";
    const start: number | null = parseTimestamp(queryFirst(item, SELECTORS.chapterTime)?.textContent ?? "");
    if (start !== null) {
      raw.push({ title, start });
    }
  }
  return normalizeChapters(raw);
}
