import { describe, expect, it } from "vitest";
import { getVideoId } from "../src/content/navigation";

describe("getVideoId", (): void => {
  it("detects watch pages", (): void => {
    expect(getVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
  });
  it("ignores Shorts, the home page and invalid IDs", (): void => {
    expect(getVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBeNull();
    expect(getVideoId("https://www.youtube.com/")).toBeNull();
    expect(getVideoId("https://www.youtube.com/watch?v=short")).toBeNull();
  });
});
