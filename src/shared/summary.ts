import type { Chapter, Summary, Verdict, VerdictRating } from "./types";

export const RATINGS: readonly VerdictRating[] = ["delivers", "partially", "clickbait"];

export const VERDICT_ICONS: Record<VerdictRating, string> = {
  delivers: "✓",
  partially: "◐",
  clickbait: "!",
};

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function toVerdict(value: unknown): Verdict | null {
  const obj: Record<string, unknown> | null = asRecord(value);
  if (obj === null || !RATINGS.includes(obj.rating as VerdictRating) || typeof obj.reason !== "string") {
    return null;
  }
  return { rating: obj.rating as VerdictRating, reason: obj.reason.trim() };
}

function isStart(value: unknown): boolean {
  return value === null || typeof value === "number";
}

function isChapter(value: unknown): value is Chapter {
  const obj: Record<string, unknown> | null = asRecord(value);
  return obj !== null && typeof obj.title === "string" && typeof obj.summary === "string" && isStart(obj.startSeconds);
}

/**
 * Checks a summary (e.g. one read from storage) against the current shape.
 * `chapters` may be missing (entries from before chapter mode) – see normalizeSummary.
 */
export function isSummary(value: unknown): value is Summary {
  const obj: Record<string, unknown> | null = asRecord(value);
  return (
    obj !== null &&
    (obj.chapters === undefined || (Array.isArray(obj.chapters) && obj.chapters.every(isChapter))) &&
    typeof obj.tldr === "string" &&
    Array.isArray(obj.points) &&
    obj.points.every((p: unknown): boolean => {
      const point: Record<string, unknown> | null = asRecord(p);
      return point !== null && typeof point.text === "string" && isStart(point.startSeconds);
    }) &&
    typeof obj.conclusion === "string" &&
    toVerdict(obj.verdict) !== null
  );
}

/** Fills in missing fields of older stored entries. */
export function normalizeSummary(summary: Summary): Summary {
  return Array.isArray(summary.chapters) ? summary : { ...summary, chapters: [] };
}
