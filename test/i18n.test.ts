import { afterEach, describe, expect, it } from "vitest";
import { errorText, lengthLabel, setUiLanguage, t, tn, verdictInfo } from "../src/shared/i18n";
import { summaryToMarkdown } from "../src/shared/markdown";
import { normalizeSettings } from "../src/shared/settings";

afterEach((): void => {
  setUiLanguage("en");
});

describe("i18n", (): void => {
  it("translates into all four languages", (): void => {
    const expected: Record<string, string> = { en: "Summarize", de: "Zusammenfassen", es: "Resumir", fr: "Résumer" };
    for (const [language, text] of Object.entries(expected)) {
      setUiLanguage(language as "en" | "de" | "es" | "fr");
      expect(t("panel.summarize")).toBe(text);
    }
  });
  it("fills in parameters and picks singular/plural", (): void => {
    setUiLanguage("de");
    expect(t("panel.jumpTo", { time: "1:05" })).toBe("Zu 1:05 springen");
    expect(tn("history.entries", 1)).toBe("1 Eintrag");
    expect(tn("history.entries", 3)).toBe("3 Einträge");
    setUiLanguage("fr");
    expect(tn("history.showPoints", 2)).toBe("Afficher 2 points clés");
  });
  it("translates errors, verdicts and lengths", (): void => {
    setUiLanguage("es");
    expect(errorText("api_error", "HTTP 500")).toBe("El proveedor de IA devolvió un error. (HTTP 500)");
    expect(verdictInfo("clickbait")).toEqual({ icon: "!", label: "El título promete más que el vídeo" });
    expect(lengthLabel("chapters")).toBe("Por capítulos");
  });
  it("defaults to English and discards unknown languages", (): void => {
    expect(normalizeSettings({}).uiLanguage).toBe("en");
    expect(normalizeSettings({ uiLanguage: "it" }).uiLanguage).toBe("en");
    expect(normalizeSettings({ uiLanguage: "fr" }).uiLanguage).toBe("fr");
    // The summary language stays German regardless.
    expect(normalizeSettings({ uiLanguage: "fr" }).language).toBe("de");
    expect(normalizeSettings({ language: "es" }).language).toBe("es");
    expect(normalizeSettings({ language: "fr" }).language).toBe("fr");
    expect(normalizeSettings({ language: "it" }).language).toBe("de");
  });
  it("translates the Markdown headings", (): void => {
    setUiLanguage("de");
    const md: string = summaryToMarkdown({
      videoId: "abc",
      title: "T",
      createdAt: 0,
      summary: { tldr: "K", points: [{ text: "p", startSeconds: null }], chapters: [], conclusion: "F", verdict: { rating: "delivers", reason: "" } },
    });
    expect(md).toContain("**Urteil:** ✓ Hält, was der Titel verspricht");
    expect(md).toContain("## Stichpunkte");
    expect(md).toContain("## Fazit");
  });
});
