import { asRecord, isSummary, normalizeSummary } from "../shared/summary";
import type { SummaryLength, Summary } from "../shared/types";

/** A stored entry – serves as both cache and history. */
export interface CacheEntry {
  key: string;
  videoId: string;
  title: string;
  /** "de", "en" or "video:<code>" */
  language: string;
  length: SummaryLength;
  /** Provider and model, e.g. "OpenAI · gpt-5-mini" (missing in older entries). */
  model?: string;
  summary: Summary;
  /** When the summary was created (ms since epoch). */
  createdAt: number;
  /** Last access (ms) – for LRU. */
  usedAt: number;
}

export const MAX_CACHE_ENTRIES: number = 500;
const STORAGE_KEY: string = "summaryCache";

/** Bump when the summary format changes – old entries will then no longer match. */
const CACHE_VERSION: string = "v2";

export function cacheKey(videoId: string, language: string, length: string, model: string): string {
  return `${CACHE_VERSION}|${videoId}|${language}|${length}|${model}`;
}

export function isCacheEntry(value: unknown): value is CacheEntry {
  const obj: Record<string, unknown> | null = asRecord(value);
  return (
    obj !== null &&
    typeof obj.key === "string" &&
    obj.key.startsWith(`${CACHE_VERSION}|`) &&
    typeof obj.videoId === "string" &&
    typeof obj.title === "string" &&
    typeof obj.language === "string" &&
    (obj.length === "short" || obj.length === "medium" || obj.length === "chapters") &&
    typeof obj.createdAt === "number" &&
    typeof obj.usedAt === "number" &&
    (obj.model === undefined || typeof obj.model === "string") &&
    isSummary(obj.summary)
  );
}

/** Pure function: returns the entry and the updated list (usedAt refreshed). */
export function lookup(entries: readonly CacheEntry[], key: string, now: number): { entry: CacheEntry | null; entries: CacheEntry[] } {
  const hit: CacheEntry | undefined = entries.find((e: CacheEntry): boolean => e.key === key);
  if (hit === undefined) {
    return { entry: null, entries: [...entries] };
  }
  const updatedHit: CacheEntry = { ...hit, usedAt: now };
  const updated: CacheEntry[] = entries.map((e: CacheEntry): CacheEntry => (e.key === key ? updatedHit : e));
  return { entry: updatedHit, entries: updated };
}

/** Pure function: inserts/replaces and evicts the least recently used entries. */
export function insert(entries: readonly CacheEntry[], entry: CacheEntry, max: number = MAX_CACHE_ENTRIES): CacheEntry[] {
  const without: CacheEntry[] = entries.filter((e: CacheEntry): boolean => e.key !== entry.key);
  const next: CacheEntry[] = [...without, entry];
  next.sort((a: CacheEntry, b: CacheEntry): number => b.usedAt - a.usedAt);
  return next.slice(0, max);
}

/** Pure function: history, newest first, optionally filtered (title, key message, bullet points). */
export function historyView(entries: readonly CacheEntry[], query: string): CacheEntry[] {
  const needle: string = query.trim().toLowerCase();
  const matches = (e: CacheEntry): boolean =>
    needle === "" ||
    [e.title, e.summary.tldr, ...e.summary.points.map((p: { text: string }): string => p.text)].some((t: string): boolean =>
      t.toLowerCase().includes(needle),
    );
  return entries.filter(matches).sort((a: CacheEntry, b: CacheEntry): number => b.createdAt - a.createdAt);
}

export async function readEntries(): Promise<CacheEntry[]> {
  const raw: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEY);
  const value: unknown = raw[STORAGE_KEY];
  return Array.isArray(value)
    ? value.filter(isCacheEntry).map((e: CacheEntry): CacheEntry => ({ ...e, summary: normalizeSummary(e.summary) }))
    : [];
}

async function writeEntries(entries: readonly CacheEntry[]): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEY]: entries });
}

export async function getCached(key: string): Promise<CacheEntry | null> {
  const result: { entry: CacheEntry | null; entries: CacheEntry[] } = lookup(await readEntries(), key, Date.now());
  if (result.entry !== null) {
    await writeEntries(result.entries);
  }
  return result.entry;
}

export async function putCached(entry: CacheEntry): Promise<void> {
  await writeEntries(insert(await readEntries(), entry));
}

export async function deleteEntry(key: string): Promise<void> {
  await writeEntries((await readEntries()).filter((e: CacheEntry): boolean => e.key !== key));
}

export async function clearEntries(): Promise<void> {
  await browser.storage.local.remove(STORAGE_KEY);
}
