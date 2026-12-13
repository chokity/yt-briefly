import { type TextPart, formatTime, splitTimestamps } from "../shared/time";
import { type MessageKey, lengthLabel, t, verdictInfo } from "../shared/i18n";
import { LENGTHS } from "../shared/settings";
import { emptyUsage, formatTokens } from "../shared/usage";
import type { Chapter, Summary, SummaryLength, SummaryPoint, TokenUsage } from "../shared/types";
import { type IconName, createIcon } from "../shared/icons";
import { WIDGET_CSS } from "./styles";

export interface WidgetCallbacks {
  onSummarize: (force: boolean) => void;
  onOpenOptions: () => void;
  /** Jumps to the given position in the video (seconds). */
  onSeek: (seconds: number) => void;
  /** Returns the current summary as Markdown (null if none is shown). */
  getMarkdown: () => string | null;
  onOpenHistory: () => void;
  /** Length changed in the panel (saved as the new default). */
  onLengthChange: (length: SummaryLength) => void;
  /** Asks a question about the video. */
  onAsk: (question: string) => Promise<ChatAnswer>;
}

export type ChatAnswer = { ok: true; answer: string; truncated: boolean; usage: TokenUsage | null } | { ok: false; message: string };


export const HOST_ID: string = "ytbriefly-host";

/** "12.3K in / 850 out" in the UI language. */
export function usageText(usage: TokenUsage): string {
  return t("tokens.inOut", { in: formatTokens(usage.input), out: formatTokens(usage.output) });
}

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

/** Button + result panel in a shadow DOM (no styling conflicts with YouTube). */
export class SummaryWidget {
  readonly host: HTMLElement;
  private readonly wrap: HTMLDivElement;
  private readonly mainButton: HTMLButtonElement;
  private readonly lengthSelect: HTMLSelectElement;
  private readonly status: HTMLSpanElement;
  private readonly tokens: HTMLSpanElement;
  private tokenState: { video: TokenUsage; total: TokenUsage } = { video: emptyUsage(), total: emptyUsage() };
  private readonly panel: HTMLDivElement;
  private readonly callbacks: WidgetCallbacks;
  private lastSummary: Summary | null = null;
  private themeObserver: MutationObserver;

  constructor(callbacks: WidgetCallbacks) {
    this.callbacks = callbacks;
    this.host = el("div");
    this.host.id = HOST_ID;
    const shadow: ShadowRoot = this.host.attachShadow({ mode: "closed" });
    const style: HTMLStyleElement = el("style", undefined, WIDGET_CSS);
    this.wrap = el("div", "wrap");
    const bar: HTMLDivElement = el("div", "bar");
    this.mainButton = el("button", "main", t("panel.summarize"));
    this.mainButton.type = "button";
    this.mainButton.title = t("panel.summarizeTitle");
    this.mainButton.addEventListener("click", (): void => this.callbacks.onSummarize(false));
    this.lengthSelect = el("select", "length");
    this.lengthSelect.setAttribute("aria-label", t("panel.lengthLabel"));
    for (const length of LENGTHS) {
      const option: HTMLOptionElement = el("option", undefined, lengthLabel(length));
      option.value = length;
      this.lengthSelect.append(option);
    }
    this.lengthSelect.addEventListener("change", (): void => this.callbacks.onLengthChange(this.length));
    this.status = el("span", "status");
    this.status.setAttribute("aria-live", "polite");
    this.tokens = el("span", "tokens");
    bar.append(this.mainButton, this.lengthSelect, this.status, this.tokens);
    this.renderTokens();
    this.panel = el("div", "panel");
    this.panel.hidden = true;
    this.panel.setAttribute("role", "region");
    this.panel.setAttribute("aria-label", t("panel.region"));
    this.wrap.append(bar, this.panel);
    shadow.append(style, this.wrap);

    this.applyTheme();
    this.themeObserver = new MutationObserver((): void => this.applyTheme());
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["dark"] });
  }

  private applyTheme(): void {
    this.wrap.classList.toggle("dark", document.documentElement.hasAttribute("dark"));
  }

  /**
   * Applies a changed UI language: the bar immediately, the displayed
   * summary or error message the next time it is rendered.
   */
  relabel(): void {
    this.mainButton.textContent = t("panel.summarize");
    this.mainButton.title = t("panel.summarizeTitle");
    this.lengthSelect.setAttribute("aria-label", t("panel.lengthLabel"));
    for (const option of Array.from(this.lengthSelect.options)) {
      option.textContent = lengthLabel(option.value as SummaryLength);
    }
    this.panel.setAttribute("aria-label", t("panel.region"));
    this.renderTokens();
  }

  /** Shows the token usage of the current video and the overall total in the bar. */
  setTokens(video: TokenUsage, total: TokenUsage): void {
    this.tokenState = { video, total };
    this.renderTokens();
  }

  private renderTokens(): void {
    const { video, total }: { video: TokenUsage; total: TokenUsage } = this.tokenState;
    this.tokens.textContent = `${t("tokens.video", { usage: usageText(video) })} · ${t("tokens.total", { usage: usageText(total) })}`;
    this.tokens.title = t("tokens.title");
  }

  get isBusy(): boolean {
    return this.mainButton.disabled;
  }

  get length(): SummaryLength {
    return this.lengthSelect.value as SummaryLength;
  }

  setLength(length: SummaryLength): void {
    this.lengthSelect.value = length;
  }

  private setBusy(busy: boolean): void {
    this.mainButton.disabled = busy;
    this.lengthSelect.disabled = busy;
  }

  reset(): void {
    this.lastSummary = null;
    this.setBusy(false);
    this.status.textContent = "";
    this.panel.hidden = true;
    this.panel.replaceChildren();
  }

  showLoading(text: string): void {
    this.setBusy(true);
    this.status.textContent = text;
  }

  showSummary(summary: Summary, meta: string): void {
    this.lastSummary = summary;
    this.setBusy(false);
    this.status.textContent = "";
    const children: HTMLElement[] = [el("p", "tldr", summary.tldr), this.verdict(summary)];
    if (summary.points.length > 0) {
      const list: HTMLUListElement = el("ul");
      for (const point of summary.points) {
        list.append(this.point(point));
      }
      children.push(list);
    }
    if (summary.chapters.length > 0) {
      const chapters: HTMLOListElement = el("ol", "chapters");
      for (const chapter of summary.chapters) {
        chapters.append(this.chapter(chapter));
      }
      children.push(chapters);
    }
    if (summary.conclusion !== "") {
      children.push(el("p", "conclusion", summary.conclusion));
    }
    children.push(el("p", "meta", meta));
    children.push(this.actions(true));
    children.push(this.chatSection());
    this.panel.replaceChildren(...children);
    this.panel.hidden = false;
  }

  private verdict(summary: Summary): HTMLElement {
    const info: { icon: string; label: string } = verdictInfo(summary.verdict.rating);
    const box: HTMLDivElement = el("div", `verdict ${summary.verdict.rating}`);
    const head: HTMLSpanElement = el("span", "verdict-label", `${info.icon} ${info.label}`);
    box.append(head);
    if (summary.verdict.reason !== "") {
      box.append(el("span", "verdict-reason", summary.verdict.reason));
    }
    return box;
  }

  private seekButton(seconds: number): HTMLButtonElement {
    const time: HTMLButtonElement = el("button", "ts", formatTime(seconds));
    time.type = "button";
    time.title = t("panel.jumpTo", { time: formatTime(seconds) });
    time.setAttribute("aria-label", t("panel.jumpTo", { time: formatTime(seconds) }));
    time.addEventListener("click", (): void => this.callbacks.onSeek(seconds));
    return time;
  }

  private chatSection(): HTMLElement {
    const section: HTMLElement = el("section", "chat");
    section.append(el("h3", "chat-title", t("chat.title")));
    const log: HTMLDivElement = el("div", "chat-log");
    log.setAttribute("aria-live", "polite");
    const form: HTMLFormElement = el("form", "chat-form");
    const input: HTMLInputElement = el("input");
    input.type = "text";
    input.maxLength = 1000;
    input.placeholder = t("chat.placeholder");
    input.setAttribute("aria-label", t("chat.inputLabel"));
    const send: HTMLButtonElement = el("button", undefined, t("chat.ask"));
    send.type = "submit";
    form.append(input, send);
    form.addEventListener("submit", (event: SubmitEvent): void => {
      event.preventDefault();
      void this.ask(input, send, log);
    });
    // YouTube keyboard shortcuts (k, f, j, l …) must not control the video while typing.
    input.addEventListener("keydown", (event: KeyboardEvent): void => event.stopPropagation());
    section.append(log, form);
    return section;
  }

  private async ask(input: HTMLInputElement, send: HTMLButtonElement, log: HTMLDivElement): Promise<void> {
    const question: string = input.value.trim();
    if (question === "" || send.disabled) {
      return;
    }
    log.append(el("p", "chat-q", question));
    const pending: HTMLParagraphElement = el("p", "chat-a pending", t("chat.thinking"));
    log.append(pending);
    input.value = "";
    input.disabled = true;
    send.disabled = true;
    const result: ChatAnswer = await this.callbacks.onAsk(question);
    if (result.ok) {
      pending.className = "chat-a";
      pending.replaceChildren(...this.richText(result.answer));
      if (result.truncated) {
        pending.append(el("span", "chat-note", ` ${t("chat.truncated")}`));
      }
      if (result.usage !== null) {
        pending.append(el("span", "chat-note tokens-note", t("tokens.meta", { usage: usageText(result.usage) })));
      }
    } else {
      pending.className = "chat-a error";
      pending.textContent = result.message;
    }
    input.disabled = false;
    send.disabled = false;
    if (input.isConnected) {
      input.focus();
    }
  }

  /** Text with clickable timestamps; everything else stays plain text. */
  private richText(text: string): Node[] {
    return splitTimestamps(text).map((part: TextPart): Node =>
      part.kind === "time" ? this.seekButton(part.seconds) : document.createTextNode(part.text),
    );
  }

  private chapter(chapter: Chapter): HTMLLIElement {
    const item: HTMLLIElement = el("li");
    const head: HTMLDivElement = el("div", "chapter-head");
    if (chapter.startSeconds !== null) {
      head.append(this.seekButton(chapter.startSeconds));
    }
    head.append(el("strong", undefined, chapter.title));
    item.append(head);
    if (chapter.summary !== "") {
      item.append(el("p", "chapter-summary", chapter.summary));
    }
    return item;
  }

  private point(point: SummaryPoint): HTMLLIElement {
    const item: HTMLLIElement = el("li");
    const seconds: number | null = point.startSeconds;
    if (seconds !== null) {
      item.append(this.seekButton(seconds));
    }
    item.append(el("span", undefined, point.text));
    return item;
  }

  showError(message: string, offerOptions: boolean): void {
    this.setBusy(false);
    this.status.textContent = "";
    const children: HTMLElement[] = [el("p", "error", message)];
    const actions: HTMLDivElement = this.actions(false);
    if (offerOptions) {
      actions.prepend(this.iconButton("settings", t("panel.openSettings"), (): void => this.callbacks.onOpenOptions()));
    }
    children.push(actions);
    this.panel.replaceChildren(...children);
    this.panel.hidden = false;
  }

  /** Icon button; the label lives in the tooltip and aria-label. */
  private iconButton(icon: IconName, label: string, onClick: () => void): HTMLButtonElement {
    const button: HTMLButtonElement = el("button", "icon");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.append(createIcon(icon));
    button.addEventListener("click", onClick);
    return button;
  }

  private actions(withCopy: boolean): HTMLDivElement {
    const box: HTMLDivElement = el("div", "actions");
    if (withCopy) {
      const copy: HTMLButtonElement = this.iconButton("copy", t("panel.copyText"), (): void => {
        void this.copyToClipboard(copy, "copy", "panel.copyText", "panel.copiedText", (s: Summary): string => summaryToPlainText(s));
      });
      const markdown: HTMLButtonElement = this.iconButton("markdown", t("panel.copyMarkdown"), (): void => {
        void this.copyToClipboard(markdown, "markdown", "panel.copyMarkdown", "panel.copiedMarkdown", (): string | null => this.callbacks.getMarkdown());
      });
      box.append(copy, markdown);
    }
    box.append(
      this.iconButton("regenerate", t(withCopy ? "panel.regenerate" : "panel.tryAgain"), (): void => this.callbacks.onSummarize(true)),
      this.iconButton("history", t("panel.openHistory"), (): void => this.callbacks.onOpenHistory()),
      this.iconButton("close", t("panel.close"), (): void => {
        this.panel.hidden = true;
        this.mainButton.focus();
      }),
    );
    return box;
  }

  /** Copies text and briefly shows a check mark (or a warning sign on failure) in the button. */
  private async copyToClipboard(
    button: HTMLButtonElement,
    icon: IconName,
    labelKey: MessageKey,
    doneKey: MessageKey,
    produce: (summary: Summary) => string | null,
  ): Promise<void> {
    if (this.lastSummary === null) {
      return;
    }
    const text: string | null = produce(this.lastSummary);
    let ok: boolean = false;
    if (text !== null) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    const label: string = t(labelKey);
    const feedback: string = t(ok ? "panel.copied" : "panel.copyFailed");
    button.replaceChildren(createIcon(ok ? "check" : "alert"));
    button.classList.add(ok ? "done" : "failed");
    button.title = feedback;
    button.setAttribute("aria-label", feedback);
    const statusText: string = ok ? t(doneKey) : feedback;
    this.status.textContent = statusText;
    setTimeout((): void => {
      button.replaceChildren(createIcon(icon));
      button.classList.remove("done", "failed");
      button.title = label;
      button.setAttribute("aria-label", label);
      if (this.status.textContent === statusText) {
        this.status.textContent = "";
      }
    }, 2000);
  }

  destroy(): void {
    this.themeObserver.disconnect();
    this.host.remove();
  }
}

export function summaryToPlainText(summary: Summary): string {
  const verdict: { icon: string; label: string } = verdictInfo(summary.verdict.rating);
  const lines: string[] = [
    summary.tldr,
    "",
    `${t("export.verdict")}: ${verdict.label}${summary.verdict.reason !== "" ? ` – ${summary.verdict.reason}` : ""}`,
    "",
    ...summary.points.map((p: SummaryPoint): string => (p.startSeconds !== null ? `• [${formatTime(p.startSeconds)}] ${p.text}` : `• ${p.text}`)),
  ];
  for (const c of summary.chapters) {
    lines.push(`${c.startSeconds !== null ? `[${formatTime(c.startSeconds)}] ` : ""}${c.title}`);
    if (c.summary !== "") {
      lines.push(`  ${c.summary}`);
    }
  }
  if (summary.conclusion !== "") {
    lines.push("", summary.conclusion);
  }
  return lines.join("\n");
}
