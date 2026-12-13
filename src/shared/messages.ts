import type { Segment } from "./time";
import type { ChatTurn, ErrorCode, ModelOption, ProviderId, Summary, SummaryLength, TokenUsage, VideoChapter } from "./types";

/** Content Script → Background */
export interface SummarizeRequest {
  type: "summarize";
  videoId: string;
  title: string;
  segments: Segment[];
  /** The video's own chapters (empty if none). */
  chapters: VideoChapter[];
  /** Length selected in the panel. */
  length: SummaryLength;
  transcriptLanguage: string;
  /** true = bypass the cache ("Regenerate"). */
  force: boolean;
}

/** Question about the video; `history` holds the previous messages (without the new question). */
export interface ChatRequest {
  type: "chat";
  title: string;
  segments: Segment[];
  history: ChatTurn[];
  question: string;
}

export interface OpenOptionsRequest {
  type: "openOptions";
}

export interface OpenHistoryRequest {
  type: "openHistory";
}


/** Options page → Background */
export interface ListModelsRequest {
  type: "listModels";
  provider: ProviderId;
  /** Key from the input field (not necessarily saved yet). */
  apiKey: string;
}

export type BackgroundRequest = SummarizeRequest | ChatRequest | ListModelsRequest | OpenOptionsRequest | OpenHistoryRequest;

/** Background → Content Script (keyboard shortcut) */
export interface TriggerRequest {
  type: "trigger";
}

export interface SummarizeSuccess {
  ok: true;
  summary: Summary;
  cached: boolean;
  /** Creation time of the summary (ms since epoch). */
  createdAt: number;
  /** Provider and model for the footer, e.g. "Claude · claude-haiku-5-5". */
  modelLabel: string;
  /** Tokens of this request; null if the summary came from the history. */
  usage: TokenUsage | null;
}

export interface Failure {
  ok: false;
  error: ErrorCode;
  /** English message (for logs); the UI translates via `error` + `detail`. */
  message: string;
  /** Technical detail, e.g. "HTTP 500: …". */
  detail?: string;
  /** Refused or truncated responses cost tokens too. */
  usage?: TokenUsage;
}

export type SummarizeResponse = SummarizeSuccess | Failure;
export type ChatResponse = { ok: true; answer: string; truncated: boolean; usage: TokenUsage | null } | Failure;
export type ListModelsResponse = { ok: true; models: ModelOption[] } | Failure;

/** Messages shown in the UI. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  no_api_key: "No API key for the selected provider. Please add one in the settings.",
  invalid_api_key: "The API key was rejected. Please check it in the settings.",
  no_model: "No model selected. Please load and pick a model in the settings.",
  rate_limit: "Too many requests or quota exhausted – please wait a moment and try again.",
  refusal: "The model declined to answer.",
  max_tokens: "The answer was too long and got cut off. Please try the “Short” length.",
  api_error: "The AI provider returned an error.",
  network: "Could not reach the AI provider.",
  invalid_response: "The model's answer had an unexpected format.",
  no_transcript: "No transcript is available for this video.",
  internal: "Unexpected error.",
};
