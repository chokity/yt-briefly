import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanSegments, cleanTranscriptText, decodeEntities, extractJsonObject, parseJson3, parseTimedText, parseTimedTextXml, segmentsToText } from "../src/transcript/parse";

const json3: string = readFileSync(new URL("./fixtures/timedtext.json3.json", import.meta.url), "utf8");
const xml: string = readFileSync(new URL("./fixtures/timedtext.xml", import.meta.url), "utf8");

describe("parseJson3", (): void => {
  it("returns segments with start time and removes noise", (): void => {
    expect(parseJson3(json3)).toEqual([
      { start: 1.2, text: "Hallo und willkommen" },
      { start: 4.3, text: "zu diesem Video." },
    ]);
    expect(segmentsToText(parseJson3(json3))).toBe("Hallo und willkommen zu diesem Video.");
  });
  it("returns [] for an empty response", (): void => {
    expect(parseJson3("")).toEqual([]);
    expect(parseJson3("{}")).toEqual([]);
  });
});

describe("parseTimedTextXml", (): void => {
  it("decodes (double-encoded) entities, strips tags and reads start times", (): void => {
    expect(parseTimedTextXml(xml)).toEqual([
      { start: 0.5, text: "Tom & Jerry" },
      { start: 2.6, text: "it's fine" },
    ]);
  });
  it("reads millisecond start times from <p t>", (): void => {
    expect(parseTimedTextXml('<p t="1500" d="900">Hi</p>')).toEqual([{ start: 1.5, text: "Hi" }]);
  });
});

describe("parseTimedText", (): void => {
  it("detects the format automatically", (): void => {
    expect(segmentsToText(parseTimedText(json3))).toContain("Hallo");
    expect(segmentsToText(parseTimedText(xml))).toContain("Jerry");
    expect(parseTimedText("   ")).toEqual([]);
  });
});

describe("decodeEntities / cleanTranscriptText", (): void => {
  it("decodes numeric entities", (): void => {
    expect(decodeEntities("&#228;&#x00FC;")).toBe("äü");
  });
  it("normalizes whitespace", (): void => {
    expect(cleanTranscriptText("  a \n\n b [Applaus] c ")).toBe("a b c");
  });
  it("discards empty segments", (): void => {
    expect(cleanSegments([{ start: 0, text: "[Musik]" }, { start: 1, text: " x " }])).toEqual([{ start: 1, text: "x" }]);
  });
});

describe("extractJsonObject", (): void => {
  it("extracts the object correctly, including braces inside strings", (): void => {
    const html: string = 'x<script>var ytInitialPlayerResponse = {"a":"}{\\"","b":{"c":1}};var other = {};</script>';
    const json: string | null = extractJsonObject(html, "ytInitialPlayerResponse = ");
    expect(json).toBe('{"a":"}{\\"","b":{"c":1}}');
    expect(JSON.parse(json ?? "")).toEqual({ a: '}{"', b: { c: 1 } });
  });
  it("returns null without a marker or for an incomplete object", (): void => {
    expect(extractJsonObject("nothing", "marker")).toBeNull();
    expect(extractJsonObject('marker {"a":1', "marker")).toBeNull();
  });
});
