import type { ProviderId } from "../../shared/types";
import { createAnthropicProvider } from "./anthropic";
import type { Provider } from "./common";
import { createGeminiProvider } from "./gemini";
import { createOpenAIProvider } from "./openai";

const registry: Record<ProviderId, Provider> = {
  anthropic: createAnthropicProvider(),
  openai: createOpenAIProvider(),
  gemini: createGeminiProvider(),
};

export function getProvider(id: ProviderId): Provider {
  return registry[id];
}
