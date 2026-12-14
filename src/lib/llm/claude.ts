import type { PromptTemplateId, Language, LearnerLevel, OutputStyle } from "@/lib/types";
import { buildStudyPrompt } from "@/lib/prompts/buildPrompt";
import { transcriptionPrompt } from "@/lib/llm/transcribe";

const anthropicEndpoint = "https://api.anthropic.com/v1/messages";
const anthropicVersion = "2023-06-01";
// The model for every Claude request unless ANTHROPIC_MODEL or a caller
// names another. Claude Sonnet 4.5 was retired on 2026-11-30; Sonnet 5.5
// costs half as much as Opus 5.5 ("claude-opus-5-5").
const defaultModel = "claude-sonnet-5-5";
// Study tasks (analyses, flashcards...), follow-up questions and readings (Thai romanization,
// kana, pinyin) run on Opus 5.5, which is more accurate at them: Sonnet 5.5
// mixed up sounds such as ค (kh) and wrote out its working.
export const strongModel = "claude-opus-5-5";

type ClaudeInput = {
  text: string;
  sourceLanguage: Language;
  userLanguage: Language;
  learnerLevel: LearnerLevel;
  outputStyle: OutputStyle;
  promptTemplateId: PromptTemplateId;
  maxOutputTokens?: number;
  // Curated dictionary entries for the source text (see buildStudyPrompt).
  reference?: string;
  // The Custom task's instructions, and edited general instructions for
  // this run (see buildPromptParts).
  customInstruction?: string;
  generalInstructions?: string;
};

type ClaudeResponse = {
  content?: Array<{ type?: string; text?: string }>;
  stop_reason?: string;
};

function getResponseText(result: ClaudeResponse) {
  return result.content?.filter((block) => block.type === "text").map((block) => block.text || "").join("\n").trim();
}

async function sendClaudeMessage(content: unknown, apiKey: string | undefined, maxTokens: number, missingKeyMessage: string, failureMessage: string, emptyMessage: string, model?: string) {
  if (!apiKey) throw new Error(missingKeyMessage);
  const response = await fetch(anthropicEndpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": anthropicVersion,
      // If the model declines a request, Anthropic re-runs it on another
      // model in the same call.
      "anthropic-beta": "server-side-fallback-2026-07-01",
    },
    body: JSON.stringify({
      model: model || process.env.ANTHROPIC_MODEL || defaultModel,
      // Current models always think before answering, and the thinking
      // counts toward max_tokens, so the limits leave room for it.
      max_tokens: maxTokens,
      output_config: { effort: "medium" },
      fallbacks: "default",
      messages: [{ role: "user", content }],
    }),
  });

  const result = await response.json() as ClaudeResponse & { error?: { message?: string } };
  if (!response.ok) throw new Error(result.error?.message || failureMessage);
  if (result.stop_reason === "refusal") throw new Error("Claude declined this request. Try rewording it, or use OpenAI for it.");

  const text = getResponseText(result);
  if (!text) throw new Error(emptyMessage);
  return text;
}

export async function runClaudeTask(input: ClaudeInput, apiKey?: string) {
  const prompt = await buildStudyPrompt(input);
  return sendClaudeMessage(prompt, apiKey, input.maxOutputTokens ?? 16000, "Add your Anthropic API key before running a task.", "Claude could not complete the task.", "Claude returned an empty result.", strongModel);
}

// model: overrides the app's default model for this one prompt.
export async function runClaudeRawPrompt(prompt: string, apiKey?: string, model?: string) {
  return sendClaudeMessage(prompt, apiKey, 16000, "Add your Anthropic API key before running a task.", "Claude could not complete the task.", "Claude returned an empty result.", model);
}

export async function extractTextWithClaude(source: Buffer, mimeType: string, apiKey?: string, language?: Language) {
  const sourceType = mimeType === "application/pdf" ? "document" : "image";
  const content = [
    { type: sourceType, source: { type: "base64", media_type: mimeType, data: source.toString("base64") } },
    { type: "text", text: transcriptionPrompt(language) },
  ];
  return sendClaudeMessage(content, apiKey, 16000, "Add your Anthropic API key before extracting text with Claude.", "Claude could not extract text from this document.", "Claude returned no readable text.");
}
