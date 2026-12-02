import { VISION_MODEL } from "@/config/groq";
import { completeChat } from "@/lib/groq/client";
import { isAbortError, toGroqError } from "@/lib/groq/errors";
import { FileProcessingError } from "./errors";
import type { VisionReader } from "./types";

/**
 * Internal image-reading stage. It converts pixels into faithful text that the
 * *selected assistant* then uses. It never produces a reply for the user.
 */

const IMAGE_PROMPT = [
  "You are the image-reading stage of a file-processing pipeline. Another assistant will answer the user's questions using only your text, so be complete and faithful.",
  "Report in this order, using exactly these headings:",
  "## Overview\nWhat the image is (photo, screenshot, scanned document, chart, diagram, …) and its overall content.",
  "## Visible text\nTranscribe ALL legible text verbatim, keeping reading order and line breaks. Render tables as Markdown tables and code exactly as written. Write [illegible] where text cannot be read. Write None if there is no text.",
  "## Layout and details\nObjects, people (never identify anyone by face), colours, user-interface elements, spatial arrangement and other notable details.",
  "## Charts and diagrams\nIf present: type, title, axes, labels, series, values and relationships, with approximate numbers where readable. Otherwise write None.",
  "Do not guess beyond what is visible. Do not address the user or add commentary. Keep transcribed text in its original language.",
].join("\n\n");

const PAGE_PROMPT = [
  "You are the OCR stage of a file-processing pipeline. The image is one scanned page of a document.",
  "Transcribe all text verbatim in reading order, preserving headings, lists and line breaks. Render tables as Markdown tables.",
  "Describe non-text elements (figures, stamps, signatures, handwriting) briefly in [square brackets]. Write [illegible] where text cannot be read.",
  "Output only the page content, with no commentary.",
].join("\n");

export function createVisionReader(options: {
  apiKey: string;
  modelId: string;
  signal: AbortSignal;
}): VisionReader | null {
  const apiKey = options.apiKey.trim();
  if (!apiKey) return null;

  return {
    async read(dataUrl, purpose) {
      try {
        return await completeChat({
          apiKey,
          model: options.modelId,
          signal: options.signal,
          temperature: VISION_MODEL.temperature,
          maxCompletionTokens: VISION_MODEL.maxCompletionTokens,
          params: VISION_MODEL.requestParams,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: purpose === "image" ? IMAGE_PROMPT : PAGE_PROMPT },
                { type: "image_url", image_url: { url: dataUrl } },
              ],
            },
          ],
        });
      } catch (error) {
        if (isAbortError(error)) throw new FileProcessingError("aborted");
        throw new FileProcessingError("visionFailed", { groqCode: toGroqError(error).code });
      }
    },
  };
}
