import type { FileFormat } from "./registry";

export type ProcessingStage = "uploading" | "reading" | "extracting" | "analyzing" | "preparing" | "ready";

/** Fine-grained progress shown next to the stage (e.g. "page 3 of 12"). */
export interface ProcessingProgress {
  kind: "page" | "ocrPage";
  current: number;
  total: number;
}

export interface ProcessingStatus {
  stage: ProcessingStage;
  progress?: ProcessingProgress;
}

/** A piece of extracted content, before it receives an id. */
export interface RawChunk {
  /** Where the text came from: "page 3", "Sheet1 rows 2-41", "lines 1-80", a heading… */
  ref: string;
  text: string;
  page?: number;
}

export interface Chunk extends RawChunk {
  id: string;
}

export type WarningCode =
  | "pdfOcrNoKey"
  | "pdfOcrSkipped"
  | "pdfOcrFailed"
  | "docxImages"
  | "truncated"
  | "sheetsEmpty"
  | "sheetTruncated"
  | "invalidJson";

/** Something the user should know about partial extraction. Localised in the UI. */
export interface ProcessingWarning {
  code: WarningCode;
  params?: Record<string, string | number>;
}

export interface ExtractionDetails {
  pageCount?: number;
  sheetNames?: string[];
  /** Programming language, for code files. */
  language?: string;
}

export interface ProcessorResult {
  chunks: RawChunk[];
  warnings: ProcessingWarning[];
  details?: ExtractionDetails;
}

/** Normalised content that is persisted with an attachment. */
export interface ExtractedContent extends ExtractionDetails {
  format: FileFormat;
  chunks: Chunk[];
  warnings: ProcessingWarning[];
  characters: number;
}

/** Reads an image (as a data URL) and returns text. See `vision.ts`. */
export interface VisionReader {
  read(dataUrl: string, purpose: "image" | "scannedPage"): Promise<string>;
}

export interface ProcessorContext {
  file: File;
  buffer: ArrayBuffer;
  fileName: string;
  /** Programming language from the registry, for code files. */
  language?: string;
  /** Null when no API key is configured. */
  vision: VisionReader | null;
  signal: AbortSignal;
  report: (status: ProcessingStatus) => void;
}

export type Processor = (context: ProcessorContext) => Promise<ProcessorResult>;
