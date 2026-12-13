import { describe, expect, it } from "vitest";
import { activeApiKey, activeModel } from "../src/shared/providers";
import { DEFAULT_SETTINGS, normalizeSettings } from "../src/shared/settings";
import type { Settings } from "../src/shared/types";

describe("normalizeSettings", (): void => {
  it("returns German as the default language and Claude Haiku as the default model", (): void => {
    const settings: Settings = normalizeSettings({});
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings.language).toBe("de");
    expect(activeModel(settings)).toBe("claude-haiku-5-5");
  });
  it("migrates the old single key as the Anthropic key", (): void => {
    expect(normalizeSettings({ apiKey: " sk-ant-1 " }).apiKeys.anthropic).toBe("sk-ant-1");
    expect(normalizeSettings({ apiKey: "old", apiKeys: { anthropic: "new" } }).apiKeys.anthropic).toBe("new");
  });
  it("takes key and model of the active provider", (): void => {
    const settings: Settings = normalizeSettings({
      provider: "openai",
      apiKeys: { openai: "sk-o", gemini: 5 },
      models: { openai: "gpt-x" },
    });
    expect(activeApiKey(settings)).toBe("sk-o");
    expect(activeModel(settings)).toBe("gpt-x");
    expect(settings.apiKeys.gemini).toBe("");
    expect(activeModel({ ...settings, provider: "gemini" })).toBe("");
  });
  it("discards unknown providers", (): void => {
    expect(normalizeSettings({ provider: "mistral" }).provider).toBe("anthropic");
  });
});
