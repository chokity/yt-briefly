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

const BASE: string = "https://generativelanguage.googleapis.com/v1beta";
const MAX_PAGES: number = 5;
const BLOCKED_FINISH: readonly string[] = ["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY"];

/** Offer only Gemini text models that support generateContent. */
export function parseGeminiModels(data: unknown): ModelOption[] {
  return asArray(asObject(data).models)
    .map((m: unknown): Record<string, unknown> => asObject(m))
    .filter((m: Record<string, unknown>): boolean => {
      const name: string = typeof m.name === "string" ? m.name : "";
      const methods: unknown[] = asArray(m.supportedGenerationMethods);
      return (
        name.startsWith("models/gemini") &&
        methods.includes("generateContent") &&
        !/(embedding|image|tts|audio|live|robotics|computer-use)/.test(name)
      );
    })
    .map((m: Record<string, unknown>): ModelOption => {
      const id: string = (m.name as string).replace(/^models\//, "");
      const display: string = typeof m.displayName === "string" && m.displayName !== "" ? m.displayName : id;
      return { id, label: display === id ? id : `${display} (${id})` };
    });
}

export function buildGeminiBody(request: CompletionRequest): Record<string, unknown> {
  const system: string = request.context !== "" ? `${request.system}\n\n${request.context}` : request.system;
  const generationConfig: Record<string, unknown> = { maxOutputTokens: request.maxTokens };
  if (request.jsonSchema !== null) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseJsonSchema = request.jsonSchema;
  }
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: request.turns.map((t: ChatTurn): { role: string; parts: { text: string }[] } => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.text }],
    })),
    generationConfig,
  };
}

/** `usageMetadata`: thinking tokens are billed like output and are therefore included. */
export function geminiUsage(data: unknown): TokenUsage | null {
  const meta: Record<string, unknown> = asObject(asObject(data).usageMetadata);
  return {
    input: tokenCount(meta.promptTokenCount),
    output: tokenCount(meta.candidatesTokenCount) + tokenCount(meta.thoughtsTokenCount),
  };
}

export function interpretGeminiResponse(data: unknown): CompletionResult {
  const root: Record<string, unknown> = asObject(data);
  if (typeof asObject(root.promptFeedback).blockReason === "string") {
    return failure("refusal");
  }
  const candidate: Record<string, unknown> = asObject(asArray(root.candidates)[0]);
  const finish: string = typeof candidate.finishReason === "string" ? candidate.finishReason : "";
  if (BLOCKED_FINISH.includes(finish)) {
    return failure("refusal");
  }
  const text: string = asArray(asObject(candidate.content).parts)
    .map((p: unknown): Record<string, unknown> => asObject(p))
    .filter((p: Record<string, unknown>): boolean => p.thought !== true && typeof p.text === "string")
    .map((p: Record<string, unknown>): string => p.text as string)
    .join("")
    .trim();
  if (text === "") {
    return finish === "MAX_TOKENS" ? failure("max_tokens") : failure("invalid_response");
  }
  return { ok: true, text, truncated: finish === "MAX_TOKENS" };
}

export function createGeminiProvider(fetchFn: FetchFn = (input: string, init?: RequestInit): Promise<Response> => fetch(input, init)): Provider {
  // Key in the header instead of the URL so it does not end up in logs or history.
  const headers: (apiKey: string) => Record<string, string> = (apiKey: string): Record<string, string> => ({ "x-goog-api-key": apiKey, "Content-Type": "application/json" });
  return {
    id: "gemini",
    async listModels(apiKey: string): Promise<ModelListResult> {
      const models: ModelOption[] = [];
      let pageToken: string = "";
      for (let page: number = 0; page < MAX_PAGES; page++) {
        const url: string = `${BASE}/models?pageSize=1000${pageToken !== "" ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
        const result: FetchResult = await fetchJson(fetchFn, url, { headers: headers(apiKey) });
        if (!result.ok) {
          return result;
        }
        models.push(...parseGeminiModels(result.data));
        const next: unknown = asObject(result.data).nextPageToken;
        if (typeof next !== "string" || next === "") {
          break;
        }
        pageToken = next;
      }
      return { ok: true, models };
    },
    async complete(apiKey: string, model: string, request: CompletionRequest): Promise<CompletionResult> {
      const result: FetchResult = await fetchJson(fetchFn, `${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: headers(apiKey),
        body: JSON.stringify(buildGeminiBody(request)),
      });
      return result.ok ? withUsage(interpretGeminiResponse(result.data), geminiUsage(result.data)) : result;
    },
  };
}
