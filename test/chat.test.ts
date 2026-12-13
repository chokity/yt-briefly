import { describe, expect, it, vi } from "vitest";
import { CHAT_MAX_HISTORY, askQuestion, buildChatRequest } from "../src/background/chat";
import type { CompletionRequest, Provider } from "../src/background/providers/common";
import type { ChatTurn } from "../src/shared/types";

describe("buildChatRequest", (): void => {
  it("puts the transcript into the context and appends the question", (): void => {
    const request: CompletionRequest = buildChatRequest({
      title: "T",
      segments: [{ start: 65, text: "Hallo" }],
      history: [
        { role: "user", text: "A?" },
        { role: "assistant", text: "A." },
      ],
      question: "  B?  ",
    });
    expect(request.context).toContain("[1:05] Hallo");
    expect(request.jsonSchema).toBeNull();
    expect(request.turns).toEqual([
      { role: "user", text: "A?" },
      { role: "assistant", text: "A." },
      { role: "user", text: "B?" },
    ]);
  });
  it("starts with the user and limits the history", (): void => {
    const history: ChatTurn[] = [];
    for (let i: number = 0; i < 30; i++) {
      history.push({ role: i % 2 === 0 ? "user" : "assistant", text: String(i) });
    }
    const turns: ChatTurn[] = buildChatRequest({ title: "T", segments: [], history, question: "new" }).turns;
    expect(turns[0].role).toBe("user");
    expect(turns.length).toBeLessThanOrEqual(CHAT_MAX_HISTORY + 1);
    expect(turns.at(-1)).toEqual({ role: "user", text: "new" });
  });
});

describe("askQuestion", (): void => {
  it("passes through the provider's answer and errors", async (): Promise<void> => {
    const complete = vi.fn().mockResolvedValueOnce({ ok: true, text: "Ja [0:00].", truncated: true });
    complete.mockResolvedValueOnce({ ok: false, error: "rate_limit", message: "x" });
    const provider: Provider = { id: "openai", listModels: vi.fn(), complete };
    const input = { title: "T", segments: [], history: [], question: "Q?" };
    expect(await askQuestion(provider, "key", "m", input)).toEqual({ ok: true, answer: "Ja [0:00].", truncated: true });
    expect(await askQuestion(provider, "key", "m", input)).toMatchObject({ ok: false, error: "rate_limit" });
    expect(complete.mock.calls[0].slice(0, 2)).toEqual(["key", "m"]);
  });
});
