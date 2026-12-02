import type { FileFormat } from "../registry";
import type { Processor } from "../types";

/**
 * One processor per format, loaded on demand so heavy parsers (PDF, DOCX,
 * XLSX) are only downloaded when such a file is actually attached.
 */
const LOADERS: Record<FileFormat, () => Promise<Processor>> = {
  pdf: async () => (await import("./pdf")).processPdf,
  docx: async () => (await import("./docx")).processDocx,
  doc: async () => (await import("./doc")).processDoc,
  text: async () => (await import("./text")).processPlainText,
  markdown: async () => (await import("./text")).processMarkdown,
  code: async () => (await import("./text")).processCode,
  csv: async () => (await import("./spreadsheet")).processCsv,
  xlsx: async () => (await import("./spreadsheet")).processXlsx,
  image: async () => (await import("./image")).processImage,
};

export function loadProcessor(format: FileFormat): Promise<Processor> {
  return LOADERS[format]();
}
