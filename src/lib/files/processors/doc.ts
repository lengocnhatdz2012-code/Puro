import { chunkPlainText } from "../chunking";
import { FileProcessingError } from "../errors";
import type { Processor } from "../types";
import { processDocx } from "./docx";

/**
 * Legacy binary .doc files cannot be parsed in the browser, so the bytes are
 * sent to Puro's own `/api/extract/doc` route (nothing is stored server-side).
 */
export const processDoc: Processor = async (context) => {
  const header = new Uint8Array(context.buffer, 0, 2);
  // Some ".doc" files are really DOCX (a zip archive starting with "PK").
  if (header[0] === 0x50 && header[1] === 0x4b) return processDocx(context);

  context.report({ stage: "extracting" });
  const form = new FormData();
  form.append("file", context.file, context.fileName);

  let response: Response;
  try {
    response = await fetch("/api/extract/doc", { method: "POST", body: form, signal: context.signal });
  } catch {
    if (context.signal.aborted) throw new FileProcessingError("aborted");
    throw new FileProcessingError("extractionFailed");
  }
  if (response.status === 422) throw new FileProcessingError("corrupted", { format: "DOC" });
  if (!response.ok) throw new FileProcessingError("extractionFailed");

  const { text } = (await response.json()) as { text?: string };
  if (!text?.trim()) throw new FileProcessingError("noContent");
  return { chunks: chunkPlainText(text), warnings: [] };
};
