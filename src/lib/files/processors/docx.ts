import mammoth from "mammoth/mammoth.browser";
import { chunkMarkdown } from "../chunking";
import { FileProcessingError } from "../errors";
import { htmlToMarkdown } from "../html-to-markdown";
import type { Processor, ProcessingWarning } from "../types";

/** DOCX -> HTML (Mammoth) -> Markdown, keeping headings, lists and tables. */
export const processDocx: Processor = async ({ buffer, report }) => {
  report({ stage: "extracting" });
  let html: string;
  try {
    html = (await mammoth.convertToHtml({ arrayBuffer: buffer.slice(0) })).value;
  } catch {
    throw new FileProcessingError("corrupted", { format: "DOCX" });
  }

  const { markdown, imageCount } = htmlToMarkdown(html);
  const warnings: ProcessingWarning[] = imageCount ? [{ code: "docxImages", params: { count: imageCount } }] : [];
  return { chunks: chunkMarkdown(markdown), warnings };
};
