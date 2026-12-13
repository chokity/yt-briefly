import { describe, expect, it } from "vitest";
import { normalizeChapters } from "../src/shared/chapters";

describe("normalizeChapters", (): void => {
  it("sorts and removes duplicates and empty titles", (): void => {
    expect(
      normalizeChapters([
        { title: " Part  2 ", start: 90.4 },
        { title: "Intro", start: 0 },
        { title: "Duplicate", start: 90 },
        { title: "", start: 30 },
      ]),
    ).toEqual([
      { title: "Intro", start: 0 },
      { title: "Part 2", start: 90 },
    ]);
  });
  it("treats a single chapter as no chapters", (): void => {
    expect(normalizeChapters([{ title: "Only one", start: 0 }])).toEqual([]);
  });
});
