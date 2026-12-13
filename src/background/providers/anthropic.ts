import Anthropic from "@anthropic-ai/sdk";
import type { Failure } from "../../shared/messages";
import type { ChatTurn, ModelOption, TokenUsage } from "../../shared/types";
import { type CompletionRequest, type CompletionResult, type ModelListResult, type Provider, failure, jsonInstruction, tokenCount, withUsage } from "./common";

export type ClientFactory = (apiKey: string) => Anthropic;

export function createClient(apiKey: string): Anthropic {
  // The key belongs to the user and lives only in the extension (never in the page context),
  // so calling the API directly from the background script is acceptable.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

/** Maps SDK errors to UI error codes – most specific class first. */
export function mapError(error: unknown): Failure {
  if (error instanceof Anthropic.AuthenticationError) {
    return failure("invalid_api_key");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return failure("rate_limit");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return failure("network");
  }
  if (error instanceof Anthropic.APIError) {
    return failure("api_error", `HTTP ${String(error.status ?? "?")}`);
  }
  return failure("internal", error instanceof Error ? error.message : undefined);
}

export interface ModelSupport {
  /** Effort "low" is allowed (otherwise omit the parameter – older models reject it). */
  lowEffort: boolean;
  /** Structured outputs (output_config.format) available. */
  structuredOutputs: boolean;
}

/** Derives from the Models API capabilities which parameters may be sent. */
export function supportFromCapabilities(capabilities: Anthropic.ModelCapabilities | null): ModelSupport {
  if (capabilities === null) {
    return { lowEffort: false, structuredOutputs: false };
  }
  return {
    lowEffort: capabilities.effort.supported && capabilities.effort.low.supported,
    structuredOutputs: capabilities.structured_outputs.supported,
  };
}

/** Input = regular + cache-write + cache-read tokens. */
export function anthropicUsage(usage: Anthropic.Usage | undefined): TokenUsage | null {
  if (usage === undefined || usage === null) {
    return null;
  }
  return {
    input: tokenCount(usage.input_tokens) + tokenCount(usage.cache_creation_input_tokens) + tokenCount(usage.cache_read_input_tokens),
    output: tokenCount(usage.output_tokens),
  };
}

/** Processes a response: stop_reason first, then the text. */
export function interpretAnthropicMessage(message: Anthropic.Message): CompletionResult {
  if (message.stop_reason === "refusal") {
    return failure("refusal");
  }
  const text: string = message.content
    .filter((block: Anthropic.ContentBlock): block is Anthropic.TextBlock => block.type === "text")
    .map((block: Anthropic.TextBlock): string => block.text)
    .join("")
    .trim();
  if (text === "") {
    return message.stop_reason === "max_tokens" ? failure("max_tokens") : failure("invalid_response");
  }
  return { ok: true, text, truncated: message.stop_reason === "max_tokens" };
}

export function createAnthropicProvider(makeClient: ClientFactory = createClient): Provider {
  const supportCache: Map<string, ModelSupport> = new Map<string, ModelSupport>();

  async function support(client: Anthropic, model: string): Promise<ModelSupport> {
    const known: ModelSupport | undefined = supportCache.get(model);
    if (known !== undefined) {
      return known;
    }
    const info: Anthropic.ModelInfo = await client.models.retrieve(model);
    const result: ModelSupport = supportFromCapabilities(info.capabilities);
    supportCache.set(model, result);
    return result;
  }

  return {
    id: "anthropic",

    async listModels(apiKey: string): Promise<ModelListResult> {
      try {
        const models: ModelOption[] = [];
        for await (const info of makeClient(apiKey).models.list({ limit: 100 })) {
          if (info.id.startsWith("claude")) {
            models.push({ id: info.id, label: info.display_name || info.id });
          }
        }
        return { ok: true, models };
      } catch (error: unknown) {
        return mapError(error);
      }
    },

    async complete(apiKey: string, model: string, request: CompletionRequest): Promise<CompletionResult> {
      const client: Anthropic = makeClient(apiKey);
      try {
        const caps: ModelSupport = await support(client, model);
        const useSchema: boolean = request.jsonSchema !== null && caps.structuredOutputs;
        const instructions: string =
          request.jsonSchema !== null && !useSchema ? request.system + jsonInstruction(request.jsonSchema) : request.system;
        const system: Anthropic.TextBlockParam[] = [{ type: "text", text: instructions }];
        if (request.context !== "") {
          // Cache breakpoint on the long context: follow-up questions read the transcript from the cache.
          system.push({ type: "text", text: request.context, cache_control: { type: "ephemeral" } });
        }
        const outputConfig: Anthropic.OutputConfig = {};
        if (caps.lowEffort) {
          outputConfig.effort = "low";
        }
        if (useSchema && request.jsonSchema !== null) {
          outputConfig.format = { type: "json_schema", schema: request.jsonSchema };
        }
        // No temperature/top_p, no prefill and no thinking parameter: newer models reject these
        // or decide for themselves how much to think.
        const message: Anthropic.Message = await client.messages.create({
          model,
          max_tokens: request.maxTokens,
          ...(Object.keys(outputConfig).length > 0 ? { output_config: outputConfig } : {}),
          system,
          messages: request.turns.map((t: ChatTurn): Anthropic.MessageParam => ({ role: t.role, content: t.text })),
        });
        return withUsage(interpretAnthropicMessage(message), anthropicUsage(message.usage));
      } catch (error: unknown) {
        return mapError(error);
      }
    },
  };
}
