import type { Failure } from "../../shared/messages";
import { ERROR_MESSAGES } from "../../shared/messages";
import type { ChatTurn, ErrorCode, ModelOption, ProviderId, TokenUsage } from "../../shared/types";

/** Provider-neutral request: instructions, optional (cacheable) context and the conversation history. */
export interface CompletionRequest {
  system: string;
  /** Long, unchanging context (transcript) – empty if it is already contained in `turns`. */
  context: string;
  /** Starts with "user", alternates and ends with "user" (see normalizeTurns). */
  turns: ChatTurn[];
  maxTokens: number;
  /** JSON schema for structured output; null = free text. */
  jsonSchema: Record<string, unknown> | null;
}

export type CompletionResult = { ok: true; text: string; truncated: boolean; usage?: TokenUsage } | Failure;
export type ModelListResult = { ok: true; models: ModelOption[] } | Failure;

export interface Provider {
  id: ProviderId;
  listModels(apiKey: string): Promise<ModelListResult>;
  complete(apiKey: string, model: string, request: CompletionRequest): Promise<CompletionResult>;
}

/** Number from an API field; missing or invalid values count as 0. */
export function tokenCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Attaches the token usage to a result – also to failures, since they were billed anyway. */
export function withUsage(result: CompletionResult, usage: TokenUsage | null): CompletionResult {
  return usage === null || (usage.input === 0 && usage.output === 0) ? result : { ...result, usage };
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export function failure(error: ErrorCode, detail?: string): Failure {
  const base: string = ERROR_MESSAGES[error];
  return detail ? { ok: false, error, message: `${base} (${detail})`, detail } : { ok: false, error, message: base };
}

function shorten(text: string, max: number = 160): string {
  const clean: string = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Error message from a JSON error body (OpenAI and Gemini: `{error: {message}}`). */
export function errorMessageFromBody(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    const error: unknown = parsed !== null && typeof parsed === "object" ? (parsed as Record<string, unknown>).error : undefined;
    if (error !== null && typeof error === "object" && typeof (error as Record<string, unknown>).message === "string") {
      return (error as Record<string, unknown>).message as string;
    }
  } catch {
    // not JSON
  }
  return body;
}

/** Maps HTTP errors to UI error codes. Gemini reports invalid keys with 400. */
export function httpFailure(status: number, message: string): Failure {
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(message))) {
    return failure("invalid_api_key");
  }
  if (status === 429) {
    return failure("rate_limit", shorten(message) || undefined);
  }
  return failure("api_error", `HTTP ${status}${message ? `: ${shorten(message)}` : ""}`);
}

/** fetch with a JSON response and uniform errors. */
export type FetchResult = { ok: true; data: unknown } | Failure;

export async function fetchJson(fetchFn: FetchFn, url: string, init: RequestInit): Promise<FetchResult> {
  let response: Response;
  try {
    response = await fetchFn(url, init);
  } catch (error: unknown) {
    return failure("network", error instanceof Error ? error.message : undefined);
  }
  const body: string = await response.text();
  if (!response.ok) {
    return httpFailure(response.status, errorMessageFromBody(body));
  }
  try {
    return { ok: true, data: JSON.parse(body) };
  } catch {
    return failure("invalid_response");
  }
}

/** Cleans up the conversation history: drop empty messages, start with "user", merge consecutive same-role messages. */
export function normalizeTurns(turns: readonly ChatTurn[]): ChatTurn[] {
  const result: ChatTurn[] = [];
  for (const turn of turns) {
    const text: string = turn.text.trim();
    if (text === "" || (turn.role !== "user" && turn.role !== "assistant")) {
      continue;
    }
    if (result.length === 0 && turn.role !== "user") {
      continue;
    }
    const last: ChatTurn | undefined = result[result.length - 1];
    if (last !== undefined && last.role === turn.role) {
      last.text = `${last.text}\n\n${text}`;
    } else {
      result.push({ role: turn.role, text });
    }
  }
  return result;
}

/** Instruction for models without structured output. */
export function jsonInstruction(schema: Record<string, unknown>): string {
  return `\n\nRespond only with a single JSON object (without a Markdown code block) that matches this JSON schema:\n${JSON.stringify(schema)}`;
}

/** Reads JSON even if the model wraps it in a code block or surrounding text. */
export function parseJsonLoose(text: string): unknown {
  const trimmed: string = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through to the lenient parsing below
  }
  const fenced: RegExpMatchArray | null = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate: string = fenced !== null ? fenced[1] : trimmed;
  const start: number = candidate.indexOf("{");
  const end: number = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function asObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
