import { describe, expect, it } from "vitest";
import { type CacheEntry, cacheKey, historyView, insert, isCacheEntry, lookup } from "../src/background/cache";
import type { Summary } from "../src/shared/types";

const summary = (tldr: string, point: string = "p"): Summary => ({
  tldr,
  points: [{ text: point, startSeconds: 0 }],
  chapters: [],
  conclusion: "",
  verdict: { rating: "delivers", reason: "" },
});

const entry = (key: string, title: string, createdAt: number, usedAt: number = createdAt, s: Summary = summary(title)): CacheEntry => ({
  key: cacheKey(key, "de", "medium", "anthropic:claude-haiku-5-5"),
  videoId: key,
  title,
  language: "de",
  length: "medium",
  summary: s,
  createdAt,
  usedAt,
});

describe("cacheKey / isCacheEntry", (): void => {
  it("builds versioned keys", (): void => {
    expect(cacheKey("abc", "de", "short", "openai:gpt-x")).toBe("v2|abc|de|short|openai:gpt-x");
  });
  it("recognizes valid entries and rejects old formats", (): void => {
    expect(isCacheEntry(entry("a", "A", 1))).toBe(true);
    expect(isCacheEntry({ key: "abc|de|short", summary: summary("x"), usedAt: 1 })).toBe(false);
    expect(isCacheEntry({ ...entry("a", "A", 1), key: "v1|a|de|medium" })).toBe(false);
    expect(isCacheEntry({ ...entry("a", "A", 1), summary: { tldr: "x", points: ["alt"], conclusion: "" } })).toBe(false);
    expect(isCacheEntry({ ...entry("a", "A", 1), length: "chapters" })).toBe(true);
    // Entries from before chapter mode (without `chapters`) remain valid.
    const withoutChapters: Record<string, unknown> = { ...summary("alt") };
    delete withoutChapters.chapters;
    expect(isCacheEntry({ ...entry("a", "A", 1), summary: withoutChapters })).toBe(true);
  });
});

describe("lookup / insert (LRU)", (): void => {
  it("finds entries and refreshes the timestamp", (): void => {
    const entries: CacheEntry[] = insert([], entry("k", "K", 1));
    const result: { entry: CacheEntry | null; entries: CacheEntry[] } = lookup(entries, cacheKey("k", "de", "medium", "anthropic:claude-haiku-5-5"), 5);
    expect(result.entry?.title).toBe("K");
    expect(result.entry?.usedAt).toBe(5);
    expect(result.entry?.createdAt).toBe(1);
    expect(result.entries[0].usedAt).toBe(5);
    expect(lookup(entries, "missing", 5).entry).toBeNull();
  });
  it("replaces existing keys", (): void => {
    const entries: CacheEntry[] = insert(insert([], entry("k", "old", 1)), entry("k", "new", 2));
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe("new");
  });
  it("evicts the least recently used entries", (): void => {
    let entries: CacheEntry[] = [];
    entries = insert(entries, entry("a", "A", 1), 2);
    entries = insert(entries, entry("b", "B", 2), 2);
    entries = lookup(entries, cacheKey("a", "de", "medium", "anthropic:claude-haiku-5-5"), 3).entries;
    entries = insert(entries, entry("c", "C", 4), 2);
    expect(entries.map((e: CacheEntry): string => e.videoId).sort()).toEqual(["a", "c"]);
  });
});

describe("historyView", (): void => {
  const entries: CacheEntry[] = [
    entry("a", "Rust lernen", 1, 9),
    entry("b", "Kochen mit Tim", 3, 1, summary("Pasta in 10 Minuten", "Wasser salzen")),
    entry("c", "Gitarre", 2),
  ];
  it("sorts by creation, newest first (not by access)", (): void => {
    expect(historyView(entries, "").map((e: CacheEntry): string => e.videoId)).toEqual(["b", "c", "a"]);
  });
  it("searches title, key message and bullet points, case-insensitively", (): void => {
    expect(historyView(entries, "RUST").map((e: CacheEntry): string => e.videoId)).toEqual(["a"]);
    expect(historyView(entries, "pasta").map((e: CacheEntry): string => e.videoId)).toEqual(["b"]);
    expect(historyView(entries, "salzen").map((e: CacheEntry): string => e.videoId)).toEqual(["b"]);
    expect(historyView(entries, "nothing")).toEqual([]);
  });
});
