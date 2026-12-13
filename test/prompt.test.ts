import { describe, expect, it } from "vitest";
import { buildSystemPrompt, buildUserMessage, prepareTranscript, validateSummary } from "../src/background/prompt";
import { isSummary } from "../src/shared/summary";

const verdict: { rating: string; reason: string } = { rating: "delivers", reason: " passt " };

describe("buildSystemPrompt", (): void => {
  it("contains language, length, timestamps, verdict and prompt-injection protection", (): void => {
    const prompt: string = buildSystemPrompt("de", "short");
    expect(prompt).toContain("Respond in German.");
    expect(prompt).toContain("exactly 3");
    expect(prompt).toContain("`timestamp`");
    expect(prompt).toContain("`clickbait`");
    expect(prompt).toContain("<transcript>");
    expect(buildSystemPrompt("video", "medium")).toContain("language of the video");
    expect(buildSystemPrompt("es", "medium")).toContain("Respond in Spanish.");
    expect(buildSystemPrompt("fr", "medium")).toContain("Respond in French.");
    expect(buildSystemPrompt("de", "chapters", true)).toContain("Use exactly these chapters");
    expect(buildSystemPrompt("de", "chapters", false)).toContain("Divide it yourself");
  });
});

describe("prepareTranscript / buildUserMessage", (): void => {
  it("builds timestamped blocks and remembers their start times", (): void => {
    const prepared: { text: string; chunkStarts: number[] } = prepareTranscript([
      { start: 0, text: "Hallo" },
      { start: 3, text: "Welt" },
      { start: 83, text: "Teil zwei" },
    ]);
    expect(prepared.text).toBe("[0:00] Hallo Welt\n[1:23] Teil zwei");
    expect(prepared.chunkStarts).toEqual([0, 83]);
  });
  it("wraps the transcript in tags", (): void => {
    expect(buildUserMessage("Titel", "[0:00] Text")).toBe("Video title: Titel\n\n<transcript>\n[0:00] Text\n</transcript>");
  });
});

describe("validateSummary", (): void => {
  it("accepts valid responses, trims and converts timestamps", (): void => {
    const result: unknown = validateSummary(
      { tldr: " A ", points: [{ text: " b ", timestamp: "1:30" }, { text: "c", timestamp: "broken" }], conclusion: " d ", verdict },
      [0, 83, 120],
    );
    expect(result).toEqual({
      tldr: "A",
      points: [
        { text: "b", startSeconds: 83 },
        { text: "c", startSeconds: null },
      ],
      chapters: [],
      conclusion: "d",
      verdict: { rating: "delivers", reason: "passt" },
    });
  });
  it("rejects invalid responses", (): void => {
    expect(validateSummary(null, [])).toBeNull();
    expect(validateSummary({ tldr: "", points: [], conclusion: "", verdict }, [])).toBeNull();
    expect(validateSummary({ tldr: "a", points: ["alt"], conclusion: "", verdict }, [])).toBeNull();
    expect(validateSummary({ tldr: "a", points: [], conclusion: "" }, [])).toBeNull();
    expect(validateSummary({ tldr: "a", points: [], conclusion: "", verdict: { rating: "super", reason: "" } }, [])).toBeNull();
  });
});

describe("validateSummary – chapters", (): void => {
  it("snaps chapters to transcript blocks when there are no video chapters", (): void => {
    const result: unknown = validateSummary(
      { tldr: "A", points: [], chapters: [{ title: " T ", timestamp: "0:50", summary: " S " }], conclusion: "", verdict },
      [0, 40],
    );
    expect(result).toMatchObject({ chapters: [{ title: "T", startSeconds: 40, summary: "S" }] });
  });
  it("rejects broken chapters", (): void => {
    expect(validateSummary({ tldr: "A", points: [], chapters: [{ title: "", timestamp: "0:00", summary: "" }], conclusion: "", verdict }, [0])).toBeNull();
  });
});

describe("isSummary", (): void => {
  it("recognizes the current format and rejects old cache entries", (): void => {
    expect(isSummary({ tldr: "a", points: [{ text: "b", startSeconds: 3 }], conclusion: "", verdict: { rating: "partially", reason: "x" } })).toBe(true);
    expect(isSummary({ tldr: "a", points: ["b"], conclusion: "" })).toBe(false);
  });
});
