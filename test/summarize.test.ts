import { describe, expect, it, vi } from "vitest";
import type { CompletionRequest, Provider } from "../src/background/providers/common";
import { interpretSummary, summarize } from "../src/background/summarize";

const valid: string = JSON.stringify({
  tldr: "Kern",
  points: [
    { text: "a", timestamp: "0:00" },
    { text: "b", timestamp: "0:25" },
  ],
  chapters: [],
  conclusion: "",
  verdict: { rating: "clickbait", reason: "Titel übertreibt." },
});

describe("interpretSummary", (): void => {
  it("reads JSON, also inside a code block, and snaps timestamps", (): void => {
    const expected = {
      ok: true,
      summary: {
        tldr: "Kern",
        points: [
          { text: "a", startSeconds: 0 },
          { text: "b", startSeconds: 21 },
        ],
        chapters: [],
        conclusion: "",
        verdict: { rating: "clickbait", reason: "Titel übertreibt." },
      },
    };
    expect(interpretSummary({ ok: true, text: valid, truncated: false }, [0, 21])).toEqual(expected);
    expect(interpretSummary({ ok: true, text: "Hier:\n```json\n" + valid + "\n```", truncated: false }, [0, 21])).toEqual(expected);
  });
  it("reports truncation, broken JSON and provider errors", (): void => {
    expect(interpretSummary({ ok: true, text: valid, truncated: true }, [0])).toMatchObject({ ok: false, error: "max_tokens" });
    expect(interpretSummary({ ok: true, text: "not json", truncated: false }, [0])).toMatchObject({ ok: false, error: "invalid_response" });
    expect(interpretSummary({ ok: false, error: "refusal", message: "x" }, [0])).toMatchObject({ ok: false, error: "refusal" });
  });
});

describe("summarize", (): void => {
  it("sends the schema, the timestamped transcript and, in chapter mode, the video chapters", async (): Promise<void> => {
    const reply: string = JSON.stringify({
      tldr: "Kern",
      points: [],
      chapters: [
        { title: "Intro", timestamp: "0:00", summary: "Begrüßung." },
        { title: "Hauptteil", timestamp: "1:10", summary: "Inhalt." },
      ],
      conclusion: "",
      verdict: { rating: "delivers", reason: "" },
    });
    const complete = vi.fn().mockResolvedValue({ ok: true, text: reply, truncated: false });
    const provider: Provider = { id: "gemini", listModels: vi.fn(), complete };
    const result = await summarize(provider, "key", "gemini-x", {
      title: "T",
      segments: [
        { start: 0, text: "Hallo" },
        { start: 30, text: "Weiter" },
        { start: 65, text: "Hauptteil" },
      ],
      chapters: [
        { title: "Intro", start: 0 },
        { title: "Hauptteil", start: 62 },
      ],
      language: "de",
      length: "chapters",
    });
    // 1:10 falls within the chapter starting at 62 s → snapped to 62.
    expect(result).toMatchObject({ ok: true, summary: { chapters: [{ startSeconds: 0 }, { startSeconds: 62 }] } });
    const request: CompletionRequest = complete.mock.calls[0][2] as CompletionRequest;
    expect(request.jsonSchema).not.toBeNull();
    expect(request.maxTokens).toBe(16000);
    expect(request.turns[0].text).toContain("<chapters>\n[0:00] Intro\n[1:02] Hauptteil\n</chapters>");
    expect(request.system).toContain("has its own chapters");
  });
  it("omits video chapters outside chapter mode", async (): Promise<void> => {
    const complete = vi.fn().mockResolvedValue({ ok: true, text: valid, truncated: false });
    const provider: Provider = { id: "openai", listModels: vi.fn(), complete };
    await summarize(provider, "k", "m", {
      title: "T",
      segments: [{ start: 0, text: "x" }],
      chapters: [
        { title: "A", start: 0 },
        { title: "B", start: 9 },
      ],
      language: "de",
      length: "medium",
    });
    const request: CompletionRequest = complete.mock.calls[0][2] as CompletionRequest;
    expect(request.turns[0].text).not.toContain("<chapters>");
    expect(request.maxTokens).toBe(6000);
  });
});
