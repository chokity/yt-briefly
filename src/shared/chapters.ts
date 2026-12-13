import type { VideoChapter } from "./types";

/**
 * Cleans up extracted chapters: drops empty titles, sorts by time and
 * removes duplicate start times. Fewer than 2 chapters count as "no chapters".
 */
export function normalizeChapters(raw: readonly VideoChapter[]): VideoChapter[] {
  const seen: Set<number> = new Set<number>();
  const chapters: VideoChapter[] = raw
    .map((c: VideoChapter): VideoChapter => ({ title: c.title.replace(/\s+/g, " ").trim(), start: Math.floor(c.start) }))
    .filter((c: VideoChapter): boolean => c.title !== "" && Number.isFinite(c.start) && c.start >= 0)
    .sort((a: VideoChapter, b: VideoChapter): number => a.start - b.start)
    .filter((c: VideoChapter): boolean => {
      if (seen.has(c.start)) {
        return false;
      }
      seen.add(c.start);
      return true;
    });
  return chapters.length >= 2 ? chapters : [];
}
