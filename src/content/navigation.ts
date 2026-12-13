/** Returns the video ID if the URL is a regular watch page (not Shorts). */
export function getVideoId(url: string): string | null {
  const parsed: URL = new URL(url);
  if (parsed.pathname !== "/watch") {
    return null;
  }
  const id: string | null = parsed.searchParams.get("v");
  return id !== null && /^[\w-]{11}$/.test(id) ? id : null;
}
