import type { GroqErrorCode } from "@/lib/groq/errors";

export type FileErrorCode =
  | "unsupported"
  | "empty"
  | "tooLarge"
  | "corrupted"
  | "passwordProtected"
  | "noContent"
  | "noApiKey"
  | "visionFailed"
  | "ocrFailed"
  | "extractionFailed"
  | "aborted";

export interface FileErrorParams {
  name?: string;
  format?: string;
  max?: string;
  types?: string;
  /** Present when the vision step failed because of a Groq error. */
  groqCode?: GroqErrorCode;
  [key: string]: string | undefined;
}

/** A failure to process a file. Always shown to the user, never hidden. */
export class FileProcessingError extends Error {
  readonly code: FileErrorCode;
  readonly params: FileErrorParams;

  constructor(code: FileErrorCode, params: FileErrorParams = {}) {
    super(code);
    this.name = "FileProcessingError";
    this.code = code;
    this.params = params;
  }
}
