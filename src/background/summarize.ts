import type { Failure } from "../shared/messages";
import type { Summary, SummaryLength, TargetLanguage, VideoChapter } from "../shared/types";
import type { Segment } from "../shared/time";
import { type CompletionResult, type Provider, failure, parseJsonLoose } from "./providers/common";
import { type PreparedTranscript, SUMMARY_SCHEMA, buildSystemPrompt, buildUserMessage, maxTokensFor, prepareTranscript, validateSummary } from "./prompt";

export interface SummarizeInput {
  title: string;
  segments: Segment[];
  /** The video's own chapters (empty if none). */
  chapters: VideoChapter[];
  language: TargetLanguage;
  length: SummaryLength;
}

export type SummarizeResult = { ok: true; summary: Summary } | Failure;

/** Checks the model response (truncation, JSON, schema) and snaps timestamps. */
export function interpretSummary(result: CompletionResult, chunkStarts: readonly number[], chapterStarts: readonly number[] = []): SummarizeResult {
  if (!result.ok) {
    return result;
  }
  if (result.truncated) {
    return failure("max_tokens");
  }
  const summary: Summary | null = validateSummary(parseJsonLoose(result.text), chunkStarts, chapterStarts);
  return summary === null ? failure("invalid_response") : { ok: true, summary };
}

export async function summarize(provider: Provider, apiKey: string, model: string, input: SummarizeInput): Promise<SummarizeResult> {
  const prepared: PreparedTranscript = prepareTranscript(input.segments);
  // Send video chapters only in chapter mode – otherwise they just cost tokens.
  const chapters: VideoChapter[] = input.length === "chapters" ? input.chapters : [];
  const result: CompletionResult = await provider.complete(apiKey, model, {
    system: buildSystemPrompt(input.language, input.length, chapters.length > 0),
    context: "",
    turns: [{ role: "user", text: buildUserMessage(input.title, prepared.text, chapters) }],
    maxTokens: maxTokensFor(input.length),
    jsonSchema: SUMMARY_SCHEMA,
  });
  return interpretSummary(
    result,
    prepared.chunkStarts,
    chapters.map((c: VideoChapter): number => c.start),
  );
}
