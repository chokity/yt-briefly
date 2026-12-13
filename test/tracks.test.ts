import { describe, expect, it } from "vitest";
import { type CaptionTrack, buildTrackUrl, getCaptionTracks, selectTrack } from "../src/transcript/tracks";

const t = (languageCode: string, kind?: string): CaptionTrack => ({ baseUrl: `/api/timedtext?lang=${languageCode}`, languageCode, kind });

describe("selectTrack", (): void => {
  it("prefers manual captions in the spoken language", (): void => {
    const tracks: CaptionTrack[] = [t("en"), t("de", "asr"), t("de-DE")];
    expect(selectTrack(tracks)?.languageCode).toBe("de-DE");
  });
  it("otherwise takes the ASR track of the spoken language before English", (): void => {
    const tracks: CaptionTrack[] = [t("en"), t("fr", "asr")];
    expect(selectTrack(tracks)).toEqual(t("fr", "asr"));
  });
  it("falls back to English and then to the first track", (): void => {
    expect(selectTrack([t("es"), t("en")])?.languageCode).toBe("en");
    expect(selectTrack([t("es"), t("it")])?.languageCode).toBe("es");
  });
  it("returns null without tracks", (): void => {
    expect(selectTrack([])).toBeNull();
  });
});

describe("getCaptionTracks", (): void => {
  it("reads tracks from the player response and ignores broken entries", (): void => {
    const tracks: CaptionTrack[] = getCaptionTracks({
      captions: { playerCaptionsTracklistRenderer: { captionTracks: [t("de"), { languageCode: "x" } as CaptionTrack] } },
    });
    expect(tracks).toHaveLength(1);
    expect(getCaptionTracks({})).toEqual([]);
  });
});

describe("buildTrackUrl", (): void => {
  it("sets fmt=json3 and resolves relative URLs", (): void => {
    const url: string = buildTrackUrl("/api/timedtext?v=abc&fmt=srv3", "https://www.youtube.com");
    expect(url).toBe("https://www.youtube.com/api/timedtext?v=abc&fmt=json3");
  });
});
