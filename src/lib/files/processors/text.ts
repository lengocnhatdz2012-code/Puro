import { chunkLines, chunkMarkdown, chunkPlainText } from "../chunking";
import { FileProcessingError } from "../errors";
import { decodeText } from "../text-utils";
import type { Processor, ProcessingWarning } from "../types";

function readText(buffer: ArrayBuffer): string {
  const text = decodeText(buffer);
  if (!text.trim()) throw new FileProcessingError("empty");
  return text;
}

export const processPlainText: Processor = async ({ buffer, report }) => {
  report({ stage: "extracting" });
  return { chunks: chunkPlainText(readText(buffer)), warnings: [] };
};

export const processMarkdown: Processor = async ({ buffer, report }) => {
  report({ stage: "extracting" });
  return { chunks: chunkMarkdown(readText(buffer)), warnings: [] };
};

export const processCode: Processor = async ({ buffer, language, report }) => {
  report({ stage: "extracting" });
  const source = readText(buffer);
  const warnings: ProcessingWarning[] = [];

  if (language === "json") {
    try {
      JSON.parse(source);
    } catch {
      warnings.push({ code: "invalidJson" });
    }
  }
  // The source is kept byte-for-byte: only split into line-based chunks.
  return { chunks: chunkLines(source), warnings, details: { language } };
};
