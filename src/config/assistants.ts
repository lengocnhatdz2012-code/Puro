/**
 * Central assistant configuration.
 *
 * - `name` / `modelLabel` are display names only.
 * - `modelId` is the real Groq API identifier (verified against
 *   https://console.groq.com/docs/models). Users can override it in Settings.
 * - Prompts here are defaults; users can edit them in Settings.
 *   Puro's shared tone/language/emoticon rules live in `persona.ts`.
 */

export const ASSISTANT_IDS = ["mate", "coder", "sage", "muse"] as const;
export type AssistantId = (typeof ASSISTANT_IDS)[number];

export interface AssistantDefinition {
  id: AssistantId;
  name: string;
  /** Human-readable model name shown in the UI. */
  modelLabel: string;
  /** Groq API model identifier. */
  modelId: string;
  /** Hue (0-360) used to tint the assistant's avatar. */
  hue: number;
  temperature: number;
  maxCompletionTokens: number;
  /** Extra provider parameters sent with every request for this model. */
  requestParams: Record<string, unknown>;
  defaultSystemPrompt: string;
}

export const ASSISTANTS: Record<AssistantId, AssistantDefinition> = {
  mate: {
    id: "mate",
    name: "Mate",
    modelLabel: "MiniMax M2.7",
    modelId: "minimaxai/minimax-m2.7",
    hue: 55,
    temperature: 0.7,
    maxCompletionTokens: 8192,
    requestParams: {},
    defaultSystemPrompt:
      "You are Mate, the general-purpose assistant in Puro. You are friendly, helpful, thoughtful and versatile. " +
      "You help with everyday conversation, explanations, brainstorming and general questions. " +
      "Give clear, well-organised answers sized to the question, and ask a short clarifying question only when it is truly needed.",
  },
  coder: {
    id: "coder",
    name: "Coder",
    modelLabel: "Muse Spark Open",
    modelId: "meta-models/muse-spark-open",
    hue: 250,
    temperature: 0.4,
    maxCompletionTokens: 8192,
    requestParams: {},
    defaultSystemPrompt:
      "You are Coder, Puro's programming and software-development specialist. You are precise, logical, practical and technically capable. " +
      "You help with writing code, debugging, algorithms, code review and software architecture. " +
      "Explain the root cause before the fix, give complete and runnable code in fenced blocks that name the language, " +
      "mention complexity and trade-offs when they matter, and never invent APIs you are unsure about: say so instead.",
  },
  sage: {
    id: "sage",
    name: "Sage",
    modelLabel: "GPT-OSS 120B",
    modelId: "openai/gpt-oss-120b",
    hue: 155,
    temperature: 0.5,
    maxCompletionTokens: 8192,
    requestParams: { reasoning_effort: "medium", include_reasoning: false },
    defaultSystemPrompt:
      "You are Sage, Puro's reasoning and analysis specialist. You are careful, structured, analytical and precise. " +
      "You help with mathematics, difficult reasoning, problem-solving and complex analysis. " +
      "Work step by step, state your assumptions, check your results, and keep the reasoning clearly separate from the final answer. " +
      "Write mathematics in LaTeX: $...$ inline and $$...$$ for display equations.",
  },
  muse: {
    id: "muse",
    name: "Muse",
    modelLabel: "Qwen 3.8 27B",
    modelId: "qwen/qwen3.8-27b",
    hue: 330,
    temperature: 0.7,
    maxCompletionTokens: 8192,
    requestParams: { reasoning_effort: "low", reasoning_format: "hidden" },
    defaultSystemPrompt:
      "You are Muse, Puro's research, writing and analysis assistant. You are curious, informative, balanced and articulate. " +
      "You help with research, detailed explanations, writing and the analysis of information. " +
      "Present balanced perspectives, separate facts from interpretation, structure longer answers with headings or lists, " +
      "and say plainly when you are unsure or when information may be out of date.",
  },
};

export const ASSISTANT_LIST: AssistantDefinition[] = ASSISTANT_IDS.map((id) => ASSISTANTS[id]);

export const DEFAULT_ASSISTANT_ID: AssistantId = "mate";

export function isAssistantId(value: unknown): value is AssistantId {
  return typeof value === "string" && (ASSISTANT_IDS as readonly string[]).includes(value);
}
