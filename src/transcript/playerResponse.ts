import { SELECTORS, queryFirst } from "../content/selectors";
import { extractJsonObject } from "./parse";
import type { PlayerResponse } from "./tracks";

interface PagePlayer {
  getPlayerResponse?: () => unknown;
}

/** Copies a page object into the content script context via JSON. */
function clonePageObject(value: unknown): PlayerResponse | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  try {
    const json: string = JSON.stringify(value);
    return JSON.parse(json) as PlayerResponse;
  } catch {
    return null;
  }
}

function matchesVideo(response: PlayerResponse | null, videoId: string): response is PlayerResponse {
  return response !== null && response.videoDetails?.videoId === videoId;
}

/** Strategy a: ask the page's player element (stays current after SPA navigation). */
function fromPlayer(videoId: string): PlayerResponse | null {
  const el: HTMLElement | null = queryFirst(document, SELECTORS.player);
  const pagePlayer: PagePlayer | undefined = (el as unknown as { wrappedJSObject?: PagePlayer } | null)?.wrappedJSObject;
  if (pagePlayer === undefined || typeof pagePlayer.getPlayerResponse !== "function") {
    return null;
  }
  try {
    const response: PlayerResponse | null = clonePageObject(pagePlayer.getPlayerResponse());
    return matchesVideo(response, videoId) ? response : null;
  } catch {
    return null;
  }
}

/** Strategy b: global `ytInitialPlayerResponse` (only current on the first page load). */
function fromInitialGlobal(videoId: string): PlayerResponse | null {
  const response: PlayerResponse | null = clonePageObject(window.wrappedJSObject?.ytInitialPlayerResponse);
  return matchesVideo(response, videoId) ? response : null;
}

/** Strategy c: re-fetch the watch page and extract the player response from the HTML. */
async function fromWatchPage(videoId: string, pageFetch: typeof fetch): Promise<PlayerResponse | null> {
  const res: Response = await pageFetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
    credentials: "include",
  });
  if (!res.ok) {
    return null;
  }
  const html: string = await res.text();
  const json: string | null = extractJsonObject(html, "ytInitialPlayerResponse = ");
  if (json === null) {
    return null;
  }
  try {
    const response: PlayerResponse = JSON.parse(json) as PlayerResponse;
    return matchesVideo(response, videoId) ? response : null;
  } catch {
    return null;
  }
}

export async function getPlayerResponse(videoId: string, pageFetch: typeof fetch): Promise<PlayerResponse | null> {
  return fromPlayer(videoId) ?? fromInitialGlobal(videoId) ?? (await fromWatchPage(videoId, pageFetch));
}
