import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { createAnthropicProvider, mapError, supportFromCapabilities } from "../src/background/providers/anthropic";
import { type CompletionRequest, type FetchFn, httpFailure, normalizeTurns, parseJsonLoose } from "../src/background/providers/common";
import { buildGeminiBody, createGeminiProvider, interpretGeminiResponse, parseGeminiModels } from "../src/background/providers/gemini";
import { buildOpenAIBody, createOpenAIProvider, interpretOpenAIResponse, parseOpenAIModels } from "../src/background/providers/openai";

const schema: Record<string, unknown> = { type: "object", properties: {}, required: [], additionalProperties: false };
const request: CompletionRequest = {
  system: "SYS",
  context: "CTX",
  turns: [{ role: "user", text: "Q" }],
  maxTokens: 100,
  jsonSchema: schema,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("common", (): void => {
  it("normalizes the history", (): void => {
    expect(
      normalizeTurns([
        { role: "assistant", text: "dropped" },
        { role: "user", text: "a" },
        { role: "user", text: " b " },
        { role: "assistant", text: "" },
      ]),
    ).toEqual([{ role: "user", text: "a\n\nb" }]);
  });
  it("maps HTTP status codes to error codes", (): void => {
    expect(httpFailure(401, "")).toMatchObject({ error: "invalid_api_key" });
    expect(httpFailure(400, "API key not valid. Please pass a valid API key.")).toMatchObject({ error: "invalid_api_key" });
    expect(httpFailure(429, "quota")).toMatchObject({ error: "rate_limit" });
    expect(httpFailure(500, "boom")).toMatchObject({ error: "api_error", message: expect.stringContaining("HTTP 500: boom") });
  });
  it("parses JSON leniently", (): void => {
    expect(parseJsonLoose('Sure: {"a":1} done')).toEqual({ a: 1 });
    expect(parseJsonLoose("nothing")).toBeNull();
  });
});

describe("anthropic", (): void => {
  function message(stop: string, text: string): Anthropic.Message {
    return { stop_reason: stop, content: [{ type: "text", text }] } as unknown as Anthropic.Message;
  }
  const caps = (effort: boolean, structured: boolean): Anthropic.ModelCapabilities =>
    ({ effort: { supported: effort, low: { supported: effort } }, structured_outputs: { supported: structured } }) as unknown as Anthropic.ModelCapabilities;

  it("reads capabilities from the Models API", (): void => {
    expect(supportFromCapabilities(caps(true, true))).toEqual({ lowEffort: true, structuredOutputs: true });
    expect(supportFromCapabilities(null)).toEqual({ lowEffort: false, structuredOutputs: false });
  });

  it("sends effort and schema only if the model supports them; context with cache breakpoint", async (): Promise<void> => {
    const create = vi.fn().mockResolvedValue(message("end_turn", "{}"));
    const retrieve = vi.fn().mockResolvedValueOnce({ capabilities: caps(true, true) }).mockResolvedValueOnce({ capabilities: caps(false, false) });
    const client: Anthropic = { messages: { create }, models: { retrieve } } as unknown as Anthropic;
    const provider = createAnthropicProvider((): Anthropic => client);

    expect(await provider.complete("k", "claude-new", request)).toEqual({ ok: true, text: "{}", truncated: false });
    const first: Record<string, unknown> = create.mock.calls[0][0] as Record<string, unknown>;
    expect(first.output_config).toEqual({ effort: "low", format: { type: "json_schema", schema } });
    expect(first.system).toEqual([
      { type: "text", text: "SYS" },
      { type: "text", text: "CTX", cache_control: { type: "ephemeral" } },
    ]);
    expect(first).not.toHaveProperty("thinking");
    expect(first).not.toHaveProperty("temperature");

    await provider.complete("k", "claude-old", request);
    const second: Record<string, unknown> = create.mock.calls[1][0] as Record<string, unknown>;
    expect(second).not.toHaveProperty("output_config");
    expect((second.system as { text: string }[])[0].text).toContain("JSON schema");

    // Capabilities are fetched only once per model.
    await provider.complete("k", "claude-new", request);
    expect(retrieve).toHaveBeenCalledTimes(2);
  });

  it("checks stop_reason and lists only Claude models", async (): Promise<void> => {
    const create = vi.fn().mockResolvedValueOnce(message("refusal", "x")).mockResolvedValueOnce(message("max_tokens", "partial"));
    async function* list(): AsyncGenerator<{ id: string; display_name: string }> {
      yield { id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5" };
      yield { id: "other", display_name: "Other" };
    }
    const client: Anthropic = {
      messages: { create },
      models: { retrieve: vi.fn().mockResolvedValue({ capabilities: null }), list },
    } as unknown as Anthropic;
    const provider = createAnthropicProvider((): Anthropic => client);
    expect(await provider.complete("k", "m", request)).toMatchObject({ ok: false, error: "refusal" });
    expect(await provider.complete("k", "m", request)).toEqual({ ok: true, text: "partial", truncated: true });
    expect(await provider.listModels("k")).toEqual({ ok: true, models: [{ id: "claude-haiku-5-5", label: "Claude Haiku 5.5" }] });
  });

  it("maps SDK error classes", (): void => {
    const headers: Headers = new Headers();
    expect(mapError(new Anthropic.AuthenticationError(401, undefined, "x", headers))).toMatchObject({ error: "invalid_api_key" });
    expect(mapError(new Anthropic.RateLimitError(429, undefined, "x", headers))).toMatchObject({ error: "rate_limit" });
    expect(mapError(new Anthropic.APIConnectionError({ message: "offline" }))).toMatchObject({ error: "network" });
    expect(mapError(new Anthropic.InternalServerError(500, undefined, "x", headers))).toMatchObject({ error: "api_error" });
  });
});

describe("openai", (): void => {
  it("filters and sorts chat models", (): void => {
    expect(
      parseOpenAIModels({
        data: [
          { id: "gpt-old", created: 1 },
          { id: "gpt-new", created: 9 },
          { id: "text-embedding-3", created: 5 },
          { id: "gpt-4o-audio-preview", created: 6 },
          { id: "o4-mini", created: 7 },
          { id: "dall-e-3", created: 8 },
        ],
      }).map((m: { id: string }): string => m.id),
    ).toEqual(["gpt-new", "o4-mini", "gpt-old"]);
  });
  it("builds the body with a strict schema and max_completion_tokens", (): void => {
    const body: Record<string, unknown> = buildOpenAIBody("gpt-x", request);
    expect(body.max_completion_tokens).toBe(100);
    expect(body).not.toHaveProperty("max_tokens");
    expect(body.messages).toEqual([
      { role: "system", content: "SYS\n\nCTX" },
      { role: "user", content: "Q" },
    ]);
    expect(body.response_format).toEqual({ type: "json_schema", json_schema: { name: "summary", strict: true, schema } });
    expect(buildOpenAIBody("gpt-x", { ...request, jsonSchema: null })).not.toHaveProperty("response_format");
  });
  it("evaluates finish_reason and refusal", (): void => {
    expect(interpretOpenAIResponse({ choices: [{ finish_reason: "stop", message: { content: " hi " } }] })).toEqual({ ok: true, text: "hi", truncated: false });
    expect(interpretOpenAIResponse({ choices: [{ finish_reason: "stop", message: { content: null, refusal: "no" } }] })).toMatchObject({ error: "refusal" });
    expect(interpretOpenAIResponse({ choices: [{ finish_reason: "length", message: { content: "" } }] })).toMatchObject({ error: "max_tokens" });
  });
  it("sends the key as a Bearer header and reports 401 as an invalid key", async (): Promise<void> => {
    const fetchFn = vi.fn<FetchFn>().mockResolvedValue(jsonResponse(401, { error: { message: "Incorrect API key" } }));
    expect(await createOpenAIProvider(fetchFn).listModels("sk-1")).toMatchObject({ ok: false, error: "invalid_api_key" });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/models");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sk-1");
  });
  it("reports network errors", async (): Promise<void> => {
    const fetchFn = vi.fn<FetchFn>().mockRejectedValue(new TypeError("NetworkError"));
    expect(await createOpenAIProvider(fetchFn).complete("k", "m", request)).toMatchObject({ ok: false, error: "network" });
  });
});

describe("gemini", (): void => {
  it("filters text models with generateContent", (): void => {
    expect(
      parseGeminiModels({
        models: [
          { name: "models/gemini-x-flash", displayName: "Gemini X Flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-embedding-1", supportedGenerationMethods: ["embedContent"] },
          { name: "models/gemini-x-image", supportedGenerationMethods: ["generateContent"] },
          { name: "models/imagen-4", supportedGenerationMethods: ["predict"] },
        ],
      }),
    ).toEqual([{ id: "gemini-x-flash", label: "Gemini X Flash (gemini-x-flash)" }]);
  });
  it("builds the body with responseJsonSchema and the model role", (): void => {
    const body: Record<string, unknown> = buildGeminiBody({
      ...request,
      turns: [
        { role: "user", text: "Q" },
        { role: "assistant", text: "A" },
        { role: "user", text: "Q2" },
      ],
    });
    expect(body.systemInstruction).toEqual({ parts: [{ text: "SYS\n\nCTX" }] });
    expect((body.contents as { role: string }[]).map((c: { role: string }): string => c.role)).toEqual(["user", "model", "user"]);
    expect(body.generationConfig).toEqual({ maxOutputTokens: 100, responseMimeType: "application/json", responseJsonSchema: schema });
  });
  it("ignores thought parts and detects blocks and truncation", (): void => {
    expect(
      interpretGeminiResponse({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "thinking", thought: true }, { text: "Answer" }] } }] }),
    ).toEqual({ ok: true, text: "Answer", truncated: false });
    expect(interpretGeminiResponse({ promptFeedback: { blockReason: "SAFETY" } })).toMatchObject({ error: "refusal" });
    expect(interpretGeminiResponse({ candidates: [{ finishReason: "SAFETY" }] })).toMatchObject({ error: "refusal" });
    expect(interpretGeminiResponse({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "partial" }] } }] })).toEqual({
      ok: true,
      text: "partial",
      truncated: true,
    });
  });
  it("sends the key in the header, not in the URL, and follows nextPageToken", async (): Promise<void> => {
    const fetchFn = vi
      .fn<FetchFn>()
      .mockResolvedValueOnce(jsonResponse(200, { models: [{ name: "models/gemini-a", supportedGenerationMethods: ["generateContent"] }], nextPageToken: "p2" }))
      .mockResolvedValueOnce(jsonResponse(200, { models: [{ name: "models/gemini-b", supportedGenerationMethods: ["generateContent"] }] }));
    const result = await createGeminiProvider(fetchFn).listModels("AIza-1");
    expect(result).toMatchObject({ ok: true, models: [{ id: "gemini-a" }, { id: "gemini-b" }] });
    expect(fetchFn.mock.calls[1][0]).toContain("pageToken=p2");
    expect(fetchFn.mock.calls[0][0]).not.toContain("AIza-1");
    expect((fetchFn.mock.calls[0][1]?.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-1");
  });
  it("calls generateContent for the selected model", async (): Promise<void> => {
    const fetchFn = vi.fn<FetchFn>().mockResolvedValue(jsonResponse(200, { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "ok" }] } }] }));
    expect(await createGeminiProvider(fetchFn).complete("k", "gemini-x", request)).toEqual({ ok: true, text: "ok", truncated: false });
    expect(fetchFn.mock.calls[0][0]).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent");
  });
});
