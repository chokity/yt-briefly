/** Pure parser functions for YouTube caption formats (no DOM, testable). */
import type { Segment } from "../shared/time";

interface Json3Segment {
  utf8?: string;
}

interface Json3Event {
  tStartMs?: number;
  segs?: Json3Segment[];
}

interface Json3Document {
  events?: Json3Event[];
}

/** Collapses whitespace and removes noise like "[Music]". */
export function cleanTranscriptText(text: string): string {
  const withoutNoise: string = text.replace(/\[(?:Musik|Music|Applaus|Applause|Gelächter|Laughter)\]/gi, " ");
  return withoutNoise.replace(/\s+/g, " ").trim();
}

/** Cleans the segment texts and discards empty segments. */
export function cleanSegments(segments: readonly Segment[]): Segment[] {
  return segments
    .map((seg: Segment): Segment => ({ start: seg.start, text: cleanTranscriptText(seg.text) }))
    .filter((seg: Segment): boolean => seg.text !== "");
}

export function segmentsToText(segments: readonly Segment[]): string {
  return segments.map((seg: Segment): string => seg.text).join(" ");
}

/** Parses the `fmt=json3` format. Returns [] if it contains nothing usable. */
export function parseJson3(raw: string): Segment[] {
  if (raw.trim() === "") {
    return [];
  }
  const doc: Json3Document = JSON.parse(raw) as Json3Document;
  const segments: Segment[] = [];
  for (const event of doc.events ?? []) {
    const text: string = (event.segs ?? [])
      .map((seg: Json3Segment): string => (typeof seg.utf8 === "string" ? seg.utf8 : ""))
      .join("");
    segments.push({ start: (event.tStartMs ?? 0) / 1000, text });
  }
  return cleanSegments(segments);
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39|#(\d+)|#x([0-9a-f]+));/gi, (match: string, dec?: string, hex?: string): string => {
    if (dec !== undefined) {
      return String.fromCodePoint(Number.parseInt(dec, 10));
    }
    if (hex !== undefined) {
      return String.fromCodePoint(Number.parseInt(hex, 16));
    }
    return ENTITIES[match.toLowerCase()] ?? match;
  });
}

/** Parses the classic XML format (`<text start=".." dur="..">…</text>` or `<p t="ms">…</p>`). */
export function parseTimedTextXml(raw: string): Segment[] {
  const segments: Segment[] = [];
  const pattern: RegExp = /<(text|p)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  let match: RegExpExecArray | null = pattern.exec(raw);
  while (match !== null) {
    const attrs: string = match[2];
    const startSec: RegExpMatchArray | null = attrs.match(/\bstart="([\d.]+)"/);
    const startMs: RegExpMatchArray | null = attrs.match(/\bt="(\d+)"/);
    const start: number = startSec !== null ? Number(startSec[1]) : startMs !== null ? Number(startMs[1]) / 1000 : 0;
    const inner: string = match[3].replace(/<[^>]+>/g, "");
    // YouTube sometimes double-encodes entities (&amp;#39;); formatting tags only become visible afterwards (&lt;b&gt;).
    const text: string = decodeEntities(decodeEntities(inner)).replace(/<\/?[a-z][^>]*>/gi, "");
    segments.push({ start, text });
    match = pattern.exec(raw);
  }
  return cleanSegments(segments);
}

/** Detects the format from the content and parses accordingly. */
export function parseTimedText(raw: string): Segment[] {
  const trimmed: string = raw.trimStart();
  if (trimmed.startsWith("{")) {
    return parseJson3(trimmed);
  }
  if (trimmed.startsWith("<")) {
    return parseTimedTextXml(trimmed);
  }
  return [];
}

/**
 * Extracts a JSON object from HTML that starts after `marker`
 * (e.g. `ytInitialPlayerResponse = {...};`). Respects strings and escapes.
 */
export function extractJsonObject(html: string, marker: string): string | null {
  const markerIndex: number = html.indexOf(marker);
  if (markerIndex < 0) {
    return null;
  }
  const start: number = html.indexOf("{", markerIndex + marker.length);
  if (start < 0) {
    return null;
  }
  let depth: number = 0;
  let inString: boolean = false;
  let escaped: boolean = false;
  for (let i: number = start; i < html.length; i++) {
    const ch: string = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return html.slice(start, i + 1);
      }
    }
  }
  return null;
}
