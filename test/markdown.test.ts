import { describe, expect, it } from "vitest";
import { summaryToMarkdown, videoUrl } from "../src/shared/markdown";

describe("videoUrl", (): void => {
  it("builds links with an optional start time", (): void => {
    expect(videoUrl("abc")).toBe("https://www.youtube.com/watch?v=abc");
    expect(videoUrl("abc", 83.7)).toBe("https://www.youtube.com/watch?v=abc&t=83s");
  });
});

describe("summaryToMarkdown", (): void => {
  it("generates front matter, verdict and timestamp links", (): void => {
    const md: string = summaryToMarkdown({
      videoId: "abc",
      title: 'A "title" [with] brackets',
      createdAt: new Date(2026, 11, 12, 15, 30).getTime(),
      summary: {
        tldr: "Core\nsecond line",
        points: [
          { text: "First point", startSeconds: 83 },
          { text: "No time", startSeconds: null },
        ],
        chapters: [],
        conclusion: "Conclusion.",
        verdict: { rating: "clickbait", reason: "Title exaggerates." },
      },
    });
    expect(md).toBe(
      [
        "---",
        'title: "A \\"title\\" [with] brackets"',
        "url: https://www.youtube.com/watch?v=abc",
        "date: 2026-12-12",
        "verdict: clickbait",
        "tags: [youtube, summary]",
        "---",
        "",
        '# [A "title" \\[with\\] brackets](https://www.youtube.com/watch?v=abc)',
        "",
        "> Core second line",
        "",
        "**Verdict:** ! Title promises more than the video – Title exaggerates.",
        "",
        "## Key points",
        "",
        "- [1:23](https://www.youtube.com/watch?v=abc&t=83s) First point",
        "- No time",
        "",
        "## Conclusion",
        "",
        "Conclusion.",
        "",
      ].join("\n"),
    );
  });
  it("omits the conclusion section without a conclusion", (): void => {
    const md: string = summaryToMarkdown({
      videoId: "abc",
      title: "T",
      createdAt: 0,
      summary: { tldr: "K", points: [], chapters: [], conclusion: "", verdict: { rating: "delivers", reason: "" } },
    });
    expect(md).not.toContain("## Conclusion");
    expect(md).not.toContain("## Key points");
    expect(md).toContain("**Verdict:** ✓ Delivers what the title promises\n");
  });
});

describe("summaryToMarkdown – chapters", (): void => {
  it("renders chapters as headings with a time link", (): void => {
    const md: string = summaryToMarkdown({
      videoId: "abc",
      title: "T",
      createdAt: 0,
      summary: {
        tldr: "K",
        points: [],
        chapters: [
          { title: "Intro", startSeconds: 0, summary: "Welcome." },
          { title: "No time", startSeconds: null, summary: "" },
        ],
        conclusion: "",
        verdict: { rating: "delivers", reason: "" },
      },
    });
    expect(md).toContain(
      "## Chapters\n\n### [0:00](https://www.youtube.com/watch?v=abc&t=0s) Intro\n\nWelcome.\n\n### No time\n",
    );
  });
});
