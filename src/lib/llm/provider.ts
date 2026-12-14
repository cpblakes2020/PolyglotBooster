import { extractTextWithClaude, runClaudeRawPrompt, runClaudeTask, strongModel } from "@/lib/llm/claude";
import { extractTextWithOpenAi, runOpenAiRawPrompt, runOpenAiTask } from "@/lib/llm/openai";
import type { Language, LearnerLevel, OutputStyle, PromptTemplateId } from "@/lib/types";

export type LlmProviderId = "anthropic" | "openai";

export const llmProviderOptions: ReadonlyArray<{ id: LlmProviderId; label: string }> = [
  { id: "anthropic", label: "Anthropic" },
  { id: "openai", label: "OpenAI" },
];

export type LlmTaskInput = {
  text: string;
  sourceLanguage: Language;
  userLanguage: Language;
  learnerLevel: LearnerLevel;
  outputStyle: OutputStyle;
  promptTemplateId: PromptTemplateId;
  // Room for a longer answer than usual (e.g. flashcards for a whole page).
  maxOutputTokens?: number;
  // Curated dictionary entries for the source text (see buildStudyPrompt).
  reference?: string;
  // The Custom task's instructions, and edited general instructions for
  // this run (see buildPromptParts).
  customInstruction?: string;
  generalInstructions?: string;
};

export type LlmProvider = {
  runTask: (input: LlmTaskInput, apiKey?: string) => Promise<string>;
  // strong: use the provider's more accurate model, where it has one.
  runRawPrompt?: (prompt: string, apiKey?: string, strong?: boolean) => Promise<string>;
  extractText?: (source: Buffer, mimeType: string, apiKey?: string, language?: Language) => Promise<string>;
};

const providers: Record<LlmProviderId, LlmProvider> = {
  anthropic: {
    runTask: runClaudeTask,
    runRawPrompt: (prompt, apiKey, strong) => runClaudeRawPrompt(prompt, apiKey, strong ? strongModel : undefined),
    extractText: extractTextWithClaude,
  },
  openai: {
    runTask: runOpenAiTask,
    runRawPrompt: (prompt, apiKey) => runOpenAiRawPrompt(prompt, apiKey),
    extractText: extractTextWithOpenAi,
  },
};

export function getLlmProvider(providerId: LlmProviderId) {
  return providers[providerId];
}

export function getRequestProvider(request: Request): LlmProviderId {
  const provider = request.headers.get("x-polyglot-provider");
  if (provider === "anthropic" || provider === "openai") return provider;
  throw new Error("Choose Anthropic or OpenAI.");
}