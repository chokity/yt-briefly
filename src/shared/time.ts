/** Time helpers for transcript segments and timestamps (pure, testable). */

export interface Segment {
  /** Start time in seconds. */
  start: number;
  text: string;
}

/** 83 → "1:23", 3723 → "1:02:03" */
export function formatTime(totalSeconds: number): string {
  const s: number = Math.max(0, Math.floor(totalSeconds));
  const hours: number = Math.floor(s / 3600);
  const minutes: number = Math.floor((s % 3600) / 60);
  const seconds: number = s % 60;
  const ss: string = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
}

/** "1:23" → 83, "1:02:03" → 3723, invalid → null */
export function parseTimestamp(text: string): number | null {
  const match: RegExpMatchArray | null = text.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (match === null) {
    return null;
  }
  const hours: number = match[1] !== undefined ? Number(match[1]) : 0;
  return hours * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

/**
 * Merges short segments into blocks of at least `minSeconds`.
 * Saves tokens (fewer markers) while still giving Claude enough time resolution.
 */
export function chunkSegments(segments: readonly Segment[], minSeconds: number): Segment[] {
  const chunks: Segment[] = [];
  let current: Segment | null = null;
  for (const seg of segments) {
    const text: string = seg.text.trim();
    if (text === "") {
      continue;
    }
    if (current === null || seg.start - current.start >= minSeconds) {
      current = { start: seg.start, text };
      chunks.push(current);
    } else {
      current.text = `${current.text} ${text}`;
    }
  }
  return chunks;
}

/** Transcript with one timestamp per block, e.g. "[1:23] Text …". */
export function formatTranscriptWithMarkers(chunks: readonly Segment[]): string {
  return chunks.map((c: Segment): string => `[${formatTime(c.start)}] ${c.text}`).join("\n");
}

/**
 * Snaps a time given by the model to the start of the block that contains it.
 * Invalid values (negative, NaN, no block) → null.
 */
export function snapToChunkStart(seconds: number, chunkStarts: readonly number[]): number | null {
  if (!Number.isFinite(seconds) || seconds < 0 || chunkStarts.length === 0) {
    return null;
  }
  let best: number = chunkStarts[0];
  for (const start of chunkStarts) {
    if (start <= seconds) {
      best = start;
    } else {
      break;
    }
  }
  return best;
}

export type TextPart = { kind: "text"; text: string } | { kind: "time"; seconds: number; label: string };

/** Splits text into text parts and timestamps like "[1:23]" or "[1:02:03]" (for jump links). */
export function splitTimestamps(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern: RegExp = /\[((?:\d+:)?\d{1,2}:\d{2})\]/g;
  let last: number = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  while (match !== null) {
    const seconds: number | null = parseTimestamp(match[1]);
    if (seconds !== null) {
      if (match.index > last) {
        parts.push({ kind: "text", text: text.slice(last, match.index) });
      }
      parts.push({ kind: "time", seconds, label: match[1] });
      last = match.index + match[0].length;
    }
    match = pattern.exec(text);
  }
  if (last < text.length) {
    parts.push({ kind: "text", text: text.slice(last) });
  }
  return parts;
}
