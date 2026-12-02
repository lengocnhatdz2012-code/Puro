import { ASSISTANTS, type AssistantId } from "./assistants";

/** Official Groq OpenAI-compatible endpoint. */
export const GROQ_API_BASE_URL = "https://api.groq.com/openai/v1";

/**
 * Internal vision/OCR stage of the file pipeline.
 *
 * This model only turns images and scanned pages into text. It never answers
 * the user: the selected assistant always writes the final reply.
 * `qwen/qwen3.8-27b` is documented by Groq as multimodal (text + image input,
 * max 3 images per request). The ID can be overridden in Settings.
 */
export const VISION_MODEL = {
  label: "Qwen 3.8 27B",
  modelId: "qwen/qwen3.8-27b",
  maxCompletionTokens: 4096,
  temperature: 0.2,
  /** "none" selects Qwen's faster non-thinking (instruct) mode. */
  requestParams: { reasoning_effort: "none" } as Record<string, unknown>,
} as const;

export type ModelSlot = AssistantId | "vision";

export const MODEL_SLOTS: ModelSlot[] = ["mate", "coder", "sage", "muse", "vision"];

export function getDefaultModelId(slot: ModelSlot): string {
  return slot === "vision" ? VISION_MODEL.modelId : ASSISTANTS[slot].modelId;
}

/** Resolve the effective model ID, preferring a non-empty user override. */
export function resolveModelId(
  slot: ModelSlot,
  overrides: Partial<Record<ModelSlot, string>>,
): string {
  const override = overrides[slot]?.trim();
  return override ? override : getDefaultModelId(slot);
}
