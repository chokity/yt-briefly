import { describe, expect, it } from "vitest";
import { summaryToPlainText } from "../src/content/ui";

describe("summaryToPlainText", (): void => {
  it("contains verdict and timestamps", (): void => {
    const text: string = summaryToPlainText({
      tldr: "Core",
      points: [
        { text: "a", startSeconds: 83 },
        { text: "b", startSeconds: null },
      ],
      chapters: [{ title: "Part 1", startSeconds: 0, summary: "What it is about." }],
      conclusion: "Conclusion",
      verdict: { rating: "partially", reason: "Only part 1." },
    });
    expect(text).toBe("Core\n\nVerdict: Partly delivers on the title – Only part 1.\n\n• [1:23] a\n• b\n[0:00] Part 1\n  What it is about.\n\nConclusion");
  });
});
