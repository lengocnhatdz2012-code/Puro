import { MAX_EXTRACTED_CHARS, MAX_FILE_BYTES } from "@/config/processing";
import { formatBytes } from "@/lib/format";
import { FileProcessingError } from "./errors";
import { loadProcessor } from "./processors";
import { resolveFileType, SUPPORTED_EXTENSIONS_LABEL, type FileFormat } from "./registry";
import type { Chunk, ExtractedContent, ProcessingStatus, ProcessorResult } from "./types";
import { createVisionReader } from "./vision";

export interface ProcessFileOptions {
  apiKey: string;
  visionModelId: string;
  signal: AbortSignal;
  onStatus: (status: ProcessingStatus) => void;
}

/** Keep chunks up to MAX_EXTRACTED_CHARS, give them ids, and refuse empty results. */
function normalise(format: FileFormat, result: ProcessorResult): ExtractedContent {
  const warnings = [...result.warnings];
  const chunks: Chunk[] = [];
  let characters = 0;

  for (const raw of result.chunks) {
    if (!raw.text.trim()) continue;
    if (characters + raw.text.length > MAX_EXTRACTED_CHARS) {
      warnings.push({ code: "truncated", params: { characters: MAX_EXTRACTED_CHARS.toLocaleString("en-US") } });
      break;
    }
    characters += raw.text.length;
    chunks.push({ ...raw, id: `c${chunks.length + 1}` });
  }

  if (chunks.length === 0) throw new FileProcessingError("noContent");
  return { format, chunks, warnings, characters, ...result.details };
}

function withContext(error: unknown, name: string, format?: string): FileProcessingError {
  if (error instanceof FileProcessingError) {
    return new FileProcessingError(error.code, { name, format, ...error.params });
  }
  return new FileProcessingError("extractionFailed", { name, format });
}

/**
 * The universal file-processing entry point. It is completely independent of
 * the selected assistant: every file becomes normalised, chunked text.
 */
export async function processFile(file: File, options: ProcessFileOptions): Promise<ExtractedContent> {
  const type = resolveFileType(file.name);
  try {
    if (!type) throw new FileProcessingError("unsupported", { types: SUPPORTED_EXTENSIONS_LABEL });
    if (file.size === 0) throw new FileProcessingError("empty");
    if (file.size > MAX_FILE_BYTES) throw new FileProcessingError("tooLarge", { max: formatBytes(MAX_FILE_BYTES) });

    options.onStatus({ stage: "uploading" });
    const buffer = await file.arrayBuffer();
    if (options.signal.aborted) throw new FileProcessingError("aborted");

    options.onStatus({ stage: "reading" });
    const processor = await loadProcessor(type.format);
    const result = await processor({
      file,
      buffer,
      fileName: file.name,
      language: type.language,
      vision: createVisionReader({
        apiKey: options.apiKey,
        modelId: options.visionModelId,
        signal: options.signal,
      }),
      signal: options.signal,
      report: options.onStatus,
    });

    options.onStatus({ stage: "preparing" });
    const content = normalise(type.format, result);
    options.onStatus({ stage: "ready" });
    return content;
  } catch (error) {
    throw withContext(error, file.name, type?.extension.toUpperCase());
  }
}
