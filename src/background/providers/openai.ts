import type { ChatTurn, ModelOption, TokenUsage } from "../../shared/types";
import {
  type CompletionRequest,
  type CompletionResult,
  type FetchFn,
  type FetchResult,
  type ModelListResult,
  type Provider,
  asArray,
  asObject,
  failure,
  fetchJson,
  tokenCount,
  withUsage,
} from "./common";

const BASE: string = "https://api.openai.com/v1";

/** Offer only text chat models (no audio, image, embedding or realtime models). */
export function isOpenAIChatModel(id: string): boolean {
  return (
    /^(gpt-|o\d|chatgpt-)/.test(id) &&
    !/(audio|realtime|tts|transcribe|image|embedding|instruct|moderation|search|computer-use|codex)/.test(id)
  );
}

export function parseOpenAIModels(data: unknown): ModelOption[] {
  return asArray(asObject(data).data)
    .map((m: unknown): { id: string; created: number } => {
      const obj: Record<string, unknown> = asObject(m);
      return { id: typeof obj.id === "string" ? obj.id : "", created: typeof obj.created === "number" ? obj.created : 0 };
    })
    .filter((m: { id: string }): boolean => isOpenAIChatModel(m.id))
    .sort((a: { created: number }, b: { created: number }): number => b.created - a.created)
    .map((m: { id: string }): ModelOption => ({ id: m.id, label: m.id }));
}

export function buildOpenAIBody(model: string, request: CompletionRequest): Record<string, unknown> {
  const system: string = request.context !== "" ? `${request.system}\n\n${request.context}` : request.system;
  const body: Record<string, unknown> = {
    model,
    // For reasoning models this also counts thinking tokens; these models reject max_tokens.
    max_completion_tokens: request.maxTokens,
    messages: [{ role: "system", content: system }, ...request.turns.map((t: ChatTurn): { role: string; content: string } => ({ role: t.role, content: t.text }))],
  };
  if (request.jsonSchema !== null) {
    body.response_format = {
      type: "json_schema",
      json_schema: { name: "summary", strict: true, schema: request.jsonSchema },
    };
  }
  return body;
}

/** `usage.prompt_tokens` / `completion_tokens` (the latter includes reasoning tokens). */
export function openAIUsage(data: unknown): TokenUsage | null {
  const usage: Record<string, unknown> = asObject(asObject(data).usage);
  return { input: tokenCount(usage.prompt_tokens), output: tokenCount(usage.completion_tokens) };
}

export function interpretOpenAIResponse(data: unknown): CompletionResult {
  const choice: Record<string, unknown> = asObject(asArray(asObject(data).choices)[0]);
  const message: Record<string, unknown> = asObject(choice.message);
  if (typeof message.refusal === "string" && message.refusal !== "") {
    return failure("refusal");
  }
  if (choice.finish_reason === "content_filter") {
    return failure("refusal");
  }
  const text: string = typeof message.content === "string" ? message.content.trim() : "";
  if (text === "") {
    return choice.finish_reason === "length" ? failure("max_tokens") : failure("invalid_response");
  }
  return { ok: true, text, truncated: choice.finish_reason === "length" };
}

export function createOpenAIProvider(fetchFn: FetchFn = (input: string, init?: RequestInit): Promise<Response> => fetch(input, init)): Provider {
  const headers: (apiKey: string) => Record<string, string> = (apiKey: string): Record<string, string> => ({
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  });
  return {
    id: "openai",
    async listModels(apiKey: string): Promise<ModelListResult> {
      const result: FetchResult = await fetchJson(fetchFn, `${BASE}/models`, { headers: headers(apiKey) });
      return result.ok ? { ok: true, models: parseOpenAIModels(result.data) } : result;
    },
    async complete(apiKey: string, model: string, request: CompletionRequest): Promise<CompletionResult> {
      const result: FetchResult = await fetchJson(fetchFn, `${BASE}/chat/completions`, {
        method: "POST",
        headers: headers(apiKey),
        body: JSON.stringify(buildOpenAIBody(model, request)),
      });
      return result.ok ? withUsage(interpretOpenAIResponse(result.data), openAIUsage(result.data)) : result;
    },
  };
}
