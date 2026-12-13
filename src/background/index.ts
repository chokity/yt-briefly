import type Browser from "webextension-polyfill";
import { historyPageUrl } from "../shared/pages";
import type {
  BackgroundRequest,
  ChatRequest,
  ChatResponse,
  Failure,
  ListModelsRequest,
  ListModelsResponse,
  SummarizeRequest,
  SummarizeResponse,
  TriggerRequest,
} from "../shared/messages";
import { ERROR_MESSAGES } from "../shared/messages";
import { activeApiKey, activeModel, modelLabel } from "../shared/providers";
import { loadSettings } from "../shared/settings";
import type { ProviderId, Settings, TokenUsage } from "../shared/types";
import { addUsage, emptyUsage, recordUsage } from "../shared/usage";
import { type CacheEntry, cacheKey, getCached, putCached } from "./cache";
import { type ChatResult, askQuestion } from "./chat";
import { getProvider } from "./providers";
import type { CompletionRequest, CompletionResult, Provider } from "./providers/common";
import { type SummarizeResult, summarize } from "./summarize";

interface Active {
  provider: ProviderId;
  apiKey: string;
  model: string;
}

/** Active provider with key and model – or the matching error. */
function resolveActive(settings: Settings): Active | Failure {
  const apiKey: string = activeApiKey(settings);
  if (apiKey === "") {
    return { ok: false, error: "no_api_key", message: ERROR_MESSAGES.no_api_key };
  }
  const model: string = activeModel(settings);
  if (model === "") {
    return { ok: false, error: "no_model", message: ERROR_MESSAGES.no_model };
  }
  return { provider: settings.provider, apiKey, model };
}

function isFailure(value: Active | Failure): value is Failure {
  return "ok" in value;
}

/** Provider that sums up the token usage of every request in `meter`. */
interface Metered {
  provider: Provider;
  meter: { usage: TokenUsage };
}

function metered(id: ProviderId): Metered {
  const inner: Provider = getProvider(id);
  const meter: { usage: TokenUsage } = { usage: emptyUsage() };
  const provider: Provider = {
    ...inner,
    complete: async (apiKey: string, model: string, request: CompletionRequest): Promise<CompletionResult> => {
      const result: CompletionResult = await inner.complete(apiKey, model, request);
      if (result.usage !== undefined) {
        meter.usage = addUsage(meter.usage, result.usage);
      }
      return result;
    },
  };
  return { provider, meter };
}

async function handleSummarize(request: SummarizeRequest): Promise<SummarizeResponse> {
  const settings: Settings = await loadSettings();
  const active: Active | Failure = resolveActive(settings);
  if (isFailure(active)) {
    return active;
  }
  const label: string = modelLabel(active.provider, active.model);
  const language: string = settings.language === "video" ? `video:${request.transcriptLanguage}` : settings.language;
  const key: string = cacheKey(request.videoId, language, request.length, `${active.provider}:${active.model}`);
  if (!request.force) {
    const cached: CacheEntry | null = await getCached(key);
    if (cached !== null) {
      return { ok: true, summary: cached.summary, cached: true, createdAt: cached.createdAt, modelLabel: cached.model ?? label, usage: null };
    }
  }
  const { provider, meter }: Metered = metered(active.provider);
  const result: SummarizeResult = await summarize(provider, active.apiKey, active.model, {
    title: request.title,
    segments: request.segments,
    chapters: request.chapters,
    language: settings.language,
    length: request.length,
  });
  await recordUsage(active.provider, meter.usage);
  if (!result.ok) {
    return { ...result, usage: meter.usage };
  }
  const now: number = Date.now();
  await putCached({
    key,
    videoId: request.videoId,
    title: request.title,
    language,
    length: request.length,
    model: label,
    summary: result.summary,
    createdAt: now,
    usedAt: now,
  });
  return { ok: true, summary: result.summary, cached: false, createdAt: now, modelLabel: label, usage: meter.usage };
}

async function handleChat(request: ChatRequest): Promise<ChatResponse> {
  const settings: Settings = await loadSettings();
  const active: Active | Failure = resolveActive(settings);
  if (isFailure(active)) {
    return active;
  }
  if (request.question.trim() === "") {
    return { ok: false, error: "internal", message: "Empty question." };
  }
  const { provider, meter }: Metered = metered(active.provider);
  const result: ChatResult = await askQuestion(provider, active.apiKey, active.model, request);
  await recordUsage(active.provider, meter.usage);
  return { ...result, usage: meter.usage };
}

async function handleListModels(request: ListModelsRequest): Promise<ListModelsResponse> {
  const apiKey: string = request.apiKey.trim();
  if (apiKey === "") {
    return { ok: false, error: "no_api_key", message: ERROR_MESSAGES.no_api_key };
  }
  return getProvider(request.provider).listModels(apiKey);
}

async function openHistory(): Promise<void> {
  await browser.tabs.create({ url: historyPageUrl() });
}

function handleMessage(message: unknown): Promise<SummarizeResponse | ChatResponse | ListModelsResponse | void> | undefined {
  const request: BackgroundRequest = message as BackgroundRequest;
  switch (request.type) {
    case "summarize":
      return handleSummarize(request);
    case "chat":
      return handleChat(request);
    case "listModels":
      return handleListModels(request);
    case "openOptions":
      return browser.runtime.openOptionsPage();
    case "openHistory":
      return openHistory();
    default:
      return undefined;
  }
}

browser.runtime.onMessage.addListener(handleMessage as Parameters<typeof browser.runtime.onMessage.addListener>[0]);

// Clicking the toolbar icon opens the history.
browser.action.onClicked.addListener((): void => {
  void openHistory();
});

browser.commands.onCommand.addListener(async (command: string): Promise<void> => {
  if (command !== "summarize") {
    return;
  }
  const tabs: Browser.Tabs.Tab[] = await browser.tabs.query({ active: true, currentWindow: true });
  const tabId: number | undefined = tabs[0]?.id;
  if (tabId !== undefined) {
    const trigger: TriggerRequest = { type: "trigger" };
    await browser.tabs.sendMessage(tabId, trigger).catch((): void => undefined);
  }
});
