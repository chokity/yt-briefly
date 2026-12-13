import type { ProviderId, Settings } from "./types";

export const PROVIDERS: readonly ProviderId[] = ["anthropic", "openai", "gemini"];

export interface ProviderInfo {
  /** Name in selection lists. */
  label: string;
  /** Short name for the footer ("Claude · claude-haiku-5-5"). */
  short: string;
  keyPlaceholder: string;
  keyUrl: string;
  keyConsole: string;
  /** Server that receives the title and transcript. */
  host: string;
}

export const PROVIDER_INFO: Record<ProviderId, ProviderInfo> = {
  anthropic: {
    label: "Anthropic (Claude)",
    short: "Claude",
    keyPlaceholder: "sk-ant-…",
    keyUrl: "https://platform.claude.com/settings/keys",
    keyConsole: "Claude Console",
    host: "api.anthropic.com",
  },
  openai: {
    label: "OpenAI",
    short: "OpenAI",
    keyPlaceholder: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
    keyConsole: "OpenAI Platform",
    host: "api.openai.com",
  },
  gemini: {
    label: "Google Gemini",
    short: "Gemini",
    keyPlaceholder: "AIza…",
    keyUrl: "https://aistudio.google.com/apikey",
    keyConsole: "Google AI Studio",
    host: "generativelanguage.googleapis.com",
  },
};

/** Default model per provider; empty means: select only after the list has been loaded. */
export const DEFAULT_MODELS: Record<ProviderId, string> = {
  anthropic: "claude-haiku-5-5",
  openai: "",
  gemini: "",
};

export function isProviderId(value: unknown): value is ProviderId {
  return PROVIDERS.includes(value as ProviderId);
}

export function activeApiKey(settings: Settings): string {
  return settings.apiKeys[settings.provider];
}

export function activeModel(settings: Settings): string {
  return settings.models[settings.provider] || DEFAULT_MODELS[settings.provider];
}

export function modelLabel(provider: ProviderId, model: string): string {
  return `${PROVIDER_INFO[provider].short} · ${model}`;
}
