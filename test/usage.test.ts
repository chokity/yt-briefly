import { describe, expect, it } from "vitest";
import { anthropicUsage } from "../src/background/providers/anthropic";
import { failure, withUsage } from "../src/background/providers/common";
import { geminiUsage } from "../src/background/providers/gemini";
import { openAIUsage } from "../src/background/providers/openai";
import { setUiLanguage } from "../src/shared/i18n";
import { addUsage, formatTokens, normalizeUsageTotals, sumTotals } from "../src/shared/usage";

describe("Token usage", (): void => {
  it("reads Anthropic usage including cache tokens", (): void => {
    expect(
      anthropicUsage({ input_tokens: 100, cache_creation_input_tokens: 2000, cache_read_input_tokens: 500, output_tokens: 80 } as never),
    ).toEqual({ input: 2600, output: 80 });
    expect(anthropicUsage(undefined)).toBeNull();
  });
  it("reads OpenAI and Gemini usage (Gemini including thinking tokens)", (): void => {
    expect(openAIUsage({ usage: { prompt_tokens: 1200, completion_tokens: 300 } })).toEqual({ input: 1200, output: 300 });
    expect(geminiUsage({ usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 100, thoughtsTokenCount: 50 } })).toEqual({
      input: 900,
      output: 150,
    });
    expect(openAIUsage({})).toEqual({ input: 0, output: 0 });
  });
  it("attaches usage to failures too, but not empty usage", (): void => {
    expect(withUsage(failure("refusal"), { input: 10, output: 2 })).toMatchObject({ ok: false, usage: { input: 10, output: 2 } });
    expect(withUsage({ ok: true, text: "x", truncated: false }, { input: 0, output: 0 })).not.toHaveProperty("usage");
  });
  it("sums and normalizes stored totals", (): void => {
    const totals = normalizeUsageTotals({ since: 5, byProvider: { openai: { input: 10, output: 1 }, gemini: { input: 5, output: -3 }, foo: { input: 9 } } });
    expect(totals.since).toBe(5);
    expect(totals.byProvider.gemini).toEqual({ input: 5, output: 0 });
    expect(sumTotals(totals)).toEqual({ input: 15, output: 1 });
    expect(addUsage({ input: 1, output: 2 }, { input: 3, output: 4 })).toEqual({ input: 4, output: 6 });
    expect(normalizeUsageTotals("broken", 7)).toMatchObject({ since: 7, byProvider: { anthropic: { input: 0, output: 0 } } });
  });
  it("formats compactly in the UI language", (): void => {
    setUiLanguage("en");
    expect(formatTokens(850)).toBe("850");
    expect(formatTokens(12_345)).toBe("12.3K");
    setUiLanguage("de");
    expect(formatTokens(12_345)).toBe("12.345");
    expect(formatTokens(1_234_567)).toMatch(/^1,2\sMio\.$/); // with a non-breaking space
    setUiLanguage("en");
  });
});
