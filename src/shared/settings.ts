import { DEFAULT_UI_LANGUAGE, isUiLanguage, setUiLanguage } from "./i18n";
import { DEFAULT_MODELS, PROVIDERS, isProviderId } from "./providers";
import type { ProviderId, Settings, SummaryLength, TargetLanguage, UiLanguage } from "./types";

/** From this transcript length (characters) on, the content script asks before sending. */
export const LONG_TRANSCRIPT_CHARS: number = 400_000;

export const DEFAULT_SETTINGS: Settings = {
  provider: "anthropic",
  apiKeys: { anthropic: "", openai: "", gemini: "" },
  models: { ...DEFAULT_MODELS },
  // Summaries default to German, even when the UI is English.
  language: "de",
  length: "medium",
  uiLanguage: DEFAULT_UI_LANGUAGE,
};

const LANGUAGES: readonly TargetLanguage[] = ["de", "en", "es", "fr", "video"];
export const LENGTHS: readonly SummaryLength[] = ["short", "medium", "chapters"];

const STORAGE_KEYS: string[] = ["apiKey", "apiKeys", "provider", "models", "language", "length", "uiLanguage"];

function stringRecord(raw: unknown, fallback: Record<ProviderId, string>): Record<ProviderId, string> {
  const source: Record<string, unknown> = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result: Record<ProviderId, string> = { ...fallback };
  for (const id of PROVIDERS) {
    const value: unknown = source[id];
    if (typeof value === "string") {
      result[id] = value.trim();
    }
  }
  return result;
}

/** Normalizes arbitrary stored data into valid settings (including migrating the old `apiKey`). */
export function normalizeSettings(raw: Record<string, unknown>): Settings {
  const apiKeys: Record<ProviderId, string> = stringRecord(raw.apiKeys, DEFAULT_SETTINGS.apiKeys);
  if (apiKeys.anthropic === "" && typeof raw.apiKey === "string") {
    apiKeys.anthropic = raw.apiKey.trim();
  }
  const models: Record<ProviderId, string> = stringRecord(raw.models, DEFAULT_SETTINGS.models);
  const provider: ProviderId = isProviderId(raw.provider) ? raw.provider : DEFAULT_SETTINGS.provider;
  const language: TargetLanguage = LANGUAGES.includes(raw.language as TargetLanguage)
    ? (raw.language as TargetLanguage)
    : DEFAULT_SETTINGS.language;
  const length: SummaryLength = LENGTHS.includes(raw.length as SummaryLength)
    ? (raw.length as SummaryLength)
    : DEFAULT_SETTINGS.length;
  const uiLanguage: UiLanguage = isUiLanguage(raw.uiLanguage) ? raw.uiLanguage : DEFAULT_SETTINGS.uiLanguage;
  return { provider, apiKeys, models, language, length, uiLanguage };
}

export async function loadSettings(): Promise<Settings> {
  const raw: Record<string, unknown> = await browser.storage.local.get(STORAGE_KEYS);
  const settings: Settings = normalizeSettings(raw);
  // Every page that loads the settings then uses the selected UI language.
  setUiLanguage(settings.uiLanguage);
  return settings;
}

export async function saveSettings(settings: Partial<Settings>): Promise<void> {
  await browser.storage.local.set(settings);
}
