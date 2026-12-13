import { uiLocale } from "./i18n";
import { PROVIDERS, isProviderId } from "./providers";
import type { ProviderId, TokenUsage } from "./types";

export const USAGE_KEY: string = "tokenUsage";

/** Total usage per provider since the last reset. */
export interface UsageTotals {
  byProvider: Record<ProviderId, TokenUsage>;
  /** Start of counting (ms since epoch). */
  since: number;
}

export function emptyUsage(): TokenUsage {
  return { input: 0, output: 0 };
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return { input: a.input + b.input, output: a.output + b.output };
}

export function isEmptyUsage(usage: TokenUsage): boolean {
  return usage.input === 0 && usage.output === 0;
}

function emptyTotals(now: number): UsageTotals {
  const byProvider: Record<ProviderId, TokenUsage> = { anthropic: emptyUsage(), openai: emptyUsage(), gemini: emptyUsage() };
  return { byProvider, since: now };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** Reads stored totals robustly; anything unknown is discarded. */
export function normalizeUsageTotals(raw: unknown, now: number = Date.now()): UsageTotals {
  const totals: UsageTotals = emptyTotals(now);
  if (raw === null || typeof raw !== "object") {
    return totals;
  }
  const record: Record<string, unknown> = raw as Record<string, unknown>;
  if (typeof record.since === "number" && Number.isFinite(record.since)) {
    totals.since = record.since;
  }
  const byProvider: unknown = record.byProvider;
  if (byProvider !== null && typeof byProvider === "object") {
    for (const [id, value] of Object.entries(byProvider as Record<string, unknown>)) {
      if (isProviderId(id) && value !== null && typeof value === "object") {
        const usage: Record<string, unknown> = value as Record<string, unknown>;
        totals.byProvider[id] = { input: count(usage.input), output: count(usage.output) };
      }
    }
  }
  return totals;
}

export function sumTotals(totals: UsageTotals): TokenUsage {
  return PROVIDERS.reduce((sum: TokenUsage, id: ProviderId): TokenUsage => addUsage(sum, totals.byProvider[id]), emptyUsage());
}

export async function loadUsageTotals(): Promise<UsageTotals> {
  const raw: Record<string, unknown> = await browser.storage.local.get(USAGE_KEY);
  return normalizeUsageTotals(raw[USAGE_KEY]);
}

/** Serializes writes so parallel requests do not overwrite each other. */
let queue: Promise<void> = Promise.resolve();

export function recordUsage(provider: ProviderId, usage: TokenUsage): Promise<void> {
  if (isEmptyUsage(usage)) {
    return queue;
  }
  queue = queue
    .then(async (): Promise<void> => {
      const totals: UsageTotals = await loadUsageTotals();
      totals.byProvider[provider] = addUsage(totals.byProvider[provider], usage);
      await browser.storage.local.set({ [USAGE_KEY]: totals });
    })
    .catch((error: unknown): void => {
      console.error("[YT Briefly] Token counter", error);
    });
  return queue;
}

export async function resetUsageTotals(): Promise<void> {
  await browser.storage.local.set({ [USAGE_KEY]: emptyTotals(Date.now()) });
}

/** Compact and in the UI language, e.g. "12.3K" or "12.300" → "12,3 Tsd.". */
export function formatTokens(value: number): string {
  return new Intl.NumberFormat(uiLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
