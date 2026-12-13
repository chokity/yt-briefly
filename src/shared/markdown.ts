import { t, verdictInfo } from "./i18n";
import { formatTime } from "./time";
import type { Summary, SummaryPoint } from "./types";

export interface MarkdownSource {
  videoId: string;
  title: string;
  summary: Summary;
  /** Creation time of the summary (ms since epoch). */
  createdAt: number;
}

export function videoUrl(videoId: string, seconds?: number): string {
  const base: string = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  return seconds === undefined ? base : `${base}&t=${Math.floor(seconds)}s`;
}

/** YYYY-MM-DD in local time. */
export function isoDate(ms: number): string {
  const d: Date = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Removes line breaks so text stays on one Markdown line. */
function oneLine(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").trim();
}

/** Link text must not contain square brackets that would end the link. */
function escapeLinkText(text: string): string {
  return text.replace(/([[\]])/g, "\\$1");
}

/**
 * Markdown with YAML front matter (for Obsidian & co.). Timestamps become links
 * that open the video at the matching position.
 */
export function summaryToMarkdown(source: MarkdownSource): string {
  const { videoId, title, summary, createdAt } = source;
  const verdict: { icon: string; label: string } = verdictInfo(summary.verdict.rating);
  const lines: string[] = [
    "---",
    // JSON strings are valid double-quoted YAML strings.
    `title: ${JSON.stringify(oneLine(title))}`,
    `url: ${videoUrl(videoId)}`,
    `date: ${isoDate(createdAt)}`,
    `verdict: ${summary.verdict.rating}`,
    "tags: [youtube, summary]",
    "---",
    "",
    `# [${escapeLinkText(oneLine(title))}](${videoUrl(videoId)})`,
    "",
    `> ${oneLine(summary.tldr)}`,
    "",
    `**${t("export.verdict")}:** ${verdict.icon} ${verdict.label}${summary.verdict.reason !== "" ? ` – ${oneLine(summary.verdict.reason)}` : ""}`,
    "",
  ];
  if (summary.points.length > 0) {
    lines.push(
      `## ${t("export.keyPoints")}`,
      "",
      ...summary.points.map((p: SummaryPoint): string =>
        p.startSeconds !== null
          ? `- [${formatTime(p.startSeconds)}](${videoUrl(videoId, p.startSeconds)}) ${oneLine(p.text)}`
          : `- ${oneLine(p.text)}`,
      ),
    );
  }
  if (summary.chapters.length > 0) {
    if (summary.points.length > 0) {
      lines.push("");
    }
    lines.push(`## ${t("export.chapters")}`);
    for (const c of summary.chapters) {
      const time: string = c.startSeconds !== null ? `[${formatTime(c.startSeconds)}](${videoUrl(videoId, c.startSeconds)}) ` : "";
      lines.push("", `### ${time}${oneLine(c.title)}`);
      if (c.summary !== "") {
        lines.push("", oneLine(c.summary));
      }
    }
  }
  if (summary.conclusion !== "") {
    lines.push("", `## ${t("export.conclusion")}`, "", oneLine(summary.conclusion));
  }
  lines.push("");
  return lines.join("\n");
}
