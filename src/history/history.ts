import { type CacheEntry, clearEntries, deleteEntry, historyView, readEntries } from "../background/cache";
import { type IconName, createIcon } from "../shared/icons";
import { summaryToMarkdown, videoUrl } from "../shared/markdown";
import { applyTranslations, getUiLanguage as getLang, lengthLabel, t, tn, uiLocale, verdictInfo } from "../shared/i18n";
import { formatTime } from "../shared/time";
import { loadSettings } from "../shared/settings";
import type { Chapter, SummaryPoint } from "../shared/types";

function byId<T extends HTMLElement>(id: string): T {
  const node: HTMLElement | null = document.getElementById(id);
  if (node === null) {
    throw new Error(`Element #${id} is missing`);
  }
  return node as T;
}

const list: HTMLOListElement = byId<HTMLOListElement>("list");
const search: HTMLInputElement = byId<HTMLInputElement>("search");
const count: HTMLSpanElement = byId<HTMLSpanElement>("count");
const status: HTMLParagraphElement = byId<HTMLParagraphElement>("status");
const empty: HTMLParagraphElement = byId<HTMLParagraphElement>("empty");
const clearAll: HTMLButtonElement = byId<HTMLButtonElement>("clearAll");

let entries: CacheEntry[] = [];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node: HTMLElementTagNameMap[K] = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function link(href: string, text: string, className?: string): HTMLAnchorElement {
  const a: HTMLAnchorElement = el("a", className, text);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

function showStatus(text: string): void {
  status.textContent = text;
  setTimeout((): void => {
    if (status.textContent === text) {
      status.textContent = "";
    }
  }, 3000);
}

function languageLabel(language: string): string {
  if (language === "de" || language === "en" || language === "es" || language === "fr") {
    return t(`lang.${language}`);
  }
  return t("lang.video", { code: language.replace(/^video:/, "") });
}

/** Icon button as in the panel; the label lives in the tooltip and aria-label. */
function iconButton(icon: IconName, label: string, onClick: () => void | Promise<void>, className?: string): HTMLButtonElement {
  const b: HTMLButtonElement = el("button", className !== undefined ? `icon ${className}` : "icon");
  b.type = "button";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.append(createIcon(icon));
  b.addEventListener("click", (): void => {
    void onClick();
  });
  return b;
}

/** Briefly shows a check mark or warning sign in the button. */
function flash(b: HTMLButtonElement, icon: IconName, label: string, ok: boolean): void {
  b.replaceChildren(createIcon(ok ? "check" : "alert"));
  b.classList.add(ok ? "done" : "failed");
  setTimeout((): void => {
    b.replaceChildren(createIcon(icon));
    b.classList.remove("done", "failed");
    b.title = label;
  }, 2000);
}

function renderEntry(entry: CacheEntry): HTMLLIElement {
  const { summary } = entry;
  const card: HTMLLIElement = el("li", "card");
  const heading: HTMLHeadingElement = el("h2");
  heading.append(link(videoUrl(entry.videoId), entry.title));

  const created: string = new Date(entry.createdAt).toLocaleString(uiLocale(), { dateStyle: "medium", timeStyle: "short" });
  const meta: HTMLParagraphElement = el(
    "p",
    "meta",
    `${created} · ${languageLabel(entry.language)} · ${lengthLabel(entry.length)}${entry.model !== undefined ? ` · ${entry.model}` : ""}`,
  );
  const verdictText: { icon: string; label: string } = verdictInfo(summary.verdict.rating);
  const verdict: HTMLSpanElement = el("span", `verdict ${summary.verdict.rating}`, `${verdictText.icon} ${verdictText.label}`);
  const tldr: HTMLParagraphElement = el("p", "tldr", summary.tldr);

  const details: HTMLDetailsElement = el("details");
  const detailLabel: string =
    summary.chapters.length > 0
      ? tn("history.showChapters", summary.chapters.length)
      : tn("history.showPoints", summary.points.length);
  details.append(el("summary", undefined, detailLabel));
  if (summary.verdict.reason !== "") {
    details.append(el("p", "reason", summary.verdict.reason));
  }
  const points: HTMLUListElement = el("ul");
  for (const point of summary.points) {
    points.append(renderPoint(entry.videoId, point));
  }
  if (summary.points.length > 0) {
    details.append(points);
  }
  if (summary.chapters.length > 0) {
    const chapters: HTMLOListElement = el("ol", "chapters");
    for (const chapter of summary.chapters) {
      chapters.append(renderChapter(entry.videoId, chapter));
    }
    details.append(chapters);
  }
  if (summary.conclusion !== "") {
    details.append(el("p", "conclusion", summary.conclusion));
  }

  const actions: HTMLDivElement = el("div", "actions");
  const copyLabel: string = t("panel.copyMarkdown");
  const copy: HTMLButtonElement = iconButton("markdown", copyLabel, async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(summaryToMarkdown(entry));
      flash(copy, "markdown", copyLabel, true);
      showStatus(t("history.copied", { title: entry.title }));
    } catch {
      flash(copy, "markdown", copyLabel, false);
      showStatus(t("history.copyFailed"));
    }
  });
  actions.append(
    copy,
    iconButton(
      "trash",
      t("history.delete"),
      async (): Promise<void> => {
        await deleteEntry(entry.key);
        showStatus(t("history.deleted", { title: entry.title }));
      },
      "danger",
    ),
  );

  card.append(heading, meta, verdict, tldr, details, actions);
  return card;
}

function renderChapter(videoId: string, chapter: Chapter): HTMLLIElement {
  const item: HTMLLIElement = el("li");
  const head: HTMLDivElement = el("div", "chapter-head");
  if (chapter.startSeconds !== null) {
    head.append(link(videoUrl(videoId, chapter.startSeconds), formatTime(chapter.startSeconds), "ts"));
  }
  head.append(el("strong", undefined, chapter.title));
  item.append(head);
  if (chapter.summary !== "") {
    item.append(el("p", "chapter-summary", chapter.summary));
  }
  return item;
}

function renderPoint(videoId: string, point: SummaryPoint): HTMLLIElement {
  const item: HTMLLIElement = el("li");
  if (point.startSeconds !== null) {
    item.append(link(videoUrl(videoId, point.startSeconds), formatTime(point.startSeconds), "ts"));
  }
  item.append(el("span", undefined, point.text));
  return item;
}

function render(): void {
  const visible: CacheEntry[] = historyView(entries, search.value);
  list.replaceChildren(...visible.map(renderEntry));
  empty.hidden = entries.length > 0;
  clearAll.disabled = entries.length === 0;
  const total: string = tn("history.entries", entries.length);
  count.textContent = search.value.trim() === "" ? total : t("history.filtered", { visible: visible.length, total });
}

async function reload(): Promise<void> {
  entries = await readEntries();
  render();
}

search.addEventListener("input", render);

clearAll.addEventListener("click", async (): Promise<void> => {
  if (window.confirm(t("history.confirmClear", { n: entries.length }))) {
    await clearEntries();
    showStatus(t("history.cleared"));
  }
});

// Apply changes (new summary in another tab, deletion) immediately.
browser.storage.onChanged.addListener((changes: Record<string, unknown>, area: string): void => {
  if (area === "local" && ("summaryCache" in changes || "uiLanguage" in changes)) {
    void init();
  }
});

async function init(): Promise<void> {
  await loadSettings();
  document.documentElement.lang = getLang();
  document.title = t("history.title");
  applyTranslations(document);
  await reload();
}

void init();
