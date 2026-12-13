import { describe, expect, it } from "vitest";
import { type Segment, chunkSegments, formatTime, formatTranscriptWithMarkers, parseTimestamp, snapToChunkStart, splitTimestamps } from "../src/shared/time";

describe("formatTime / parseTimestamp", (): void => {
  it("formats minutes and hours", (): void => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(83.9)).toBe("1:23");
    expect(formatTime(3723)).toBe("1:02:03");
  });
  it("parses timestamps and is the inverse of formatTime", (): void => {
    expect(parseTimestamp("1:23")).toBe(83);
    expect(parseTimestamp(" 1:02:03 ")).toBe(3723);
    expect(parseTimestamp(formatTime(4000))).toBe(4000);
    expect(parseTimestamp("[1:23]")).toBeNull();
    expect(parseTimestamp("abc")).toBeNull();
  });
});

describe("chunkSegments", (): void => {
  it("merges segments into blocks of at least n seconds", (): void => {
    const segs: Segment[] = [
      { start: 0, text: "a" },
      { start: 5, text: "b" },
      { start: 21, text: "c" },
      { start: 30, text: " " },
      { start: 45, text: "d" },
    ];
    expect(chunkSegments(segs, 20)).toEqual([
      { start: 0, text: "a b" },
      { start: 21, text: "c" },
      { start: 45, text: "d" },
    ]);
  });
  it("does not mutate the input", (): void => {
    const segs: Segment[] = [{ start: 0, text: "a" }, { start: 1, text: "b" }];
    chunkSegments(segs, 20);
    expect(segs[0].text).toBe("a");
  });
});

describe("formatTranscriptWithMarkers", (): void => {
  it("sets one timestamp per block", (): void => {
    expect(formatTranscriptWithMarkers([{ start: 0, text: "a" }, { start: 83, text: "b" }])).toBe("[0:00] a\n[1:23] b");
  });
});

describe("snapToChunkStart", (): void => {
  it("snaps times to the start of the containing block", (): void => {
    const starts: number[] = [0, 21, 45];
    expect(snapToChunkStart(21, starts)).toBe(21);
    expect(snapToChunkStart(30, starts)).toBe(21);
    expect(snapToChunkStart(999, starts)).toBe(45);
  });
  it("returns null for invalid input", (): void => {
    expect(snapToChunkStart(-1, [0])).toBeNull();
    expect(snapToChunkStart(Number.NaN, [0])).toBeNull();
    expect(snapToChunkStart(10, [])).toBeNull();
  });
});

describe("splitTimestamps", (): void => {
  it("detects timestamps in square brackets", (): void => {
    expect(splitTimestamps("From [1:05] and [1:02:03].")).toEqual([
      { kind: "text", text: "From " },
      { kind: "time", seconds: 65, label: "1:05" },
      { kind: "text", text: " and " },
      { kind: "time", seconds: 3723, label: "1:02:03" },
      { kind: "text", text: "." },
    ]);
  });
  it("leaves everything else unchanged", (): void => {
    expect(splitTimestamps("[a] 1:05 [99]")).toEqual([{ kind: "text", text: "[a] 1:05 [99]" }]);
  });
});
