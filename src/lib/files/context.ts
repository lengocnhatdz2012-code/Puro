import { ATTACHMENT_CONTEXT_BUDGET_CHARS } from "@/config/processing";
import { rankChunks } from "./retrieval";
import { fenceFor } from "./text-utils";
import type { Chunk, ExtractedContent, ProcessingWarning } from "./types";

/**
 * Turns the conversation's processed attachments into one text block for the
 * selected assistant's system prompt. Small files are included in full; larger
 * ones are reduced to the sections most relevant to the user's question.
 */

export interface ContextAttachment {
  name: string;
  content: ExtractedContent;
}

interface IndexedChunk extends Chunk {
  fileIndex: number;
  position: number;
}

const HEADER_OVERHEAD = 40;

function describeFile({ content }: ContextAttachment): string {
  switch (content.format) {
    case "pdf":
      return `PDF, ${content.pageCount ?? "?"} pages`;
    case "image":
      return "image (read by a vision model; you receive its description and transcription, not the pixels)";
    case "csv":
    case "xlsx":
      return `spreadsheet, sheets: ${content.sheetNames?.join(", ") ?? "?"}`;
    case "code":
      return `${content.language ?? "source"} source code`;
    case "markdown":
      return "Markdown document";
    case "text":
      return "plain text document";
    default:
      return "Word document";
  }
}

function warningForModel(warning: ProcessingWarning): string | null {
  const p = warning.params ?? {};
  switch (warning.code) {
    case "pdfOcrNoKey":
      return `pages ${p.pages} are scanned images and were NOT read`;
    case "pdfOcrFailed":
      return `pages ${p.pages} could not be read and are missing`;
    case "pdfOcrSkipped":
      return `pages ${p.pages} are scanned images and were NOT read (page limit)`;
    case "docxImages":
      return `${p.count} embedded image(s) were not analysed`;
    case "truncated":
      return "the file was too large and was cut off";
    case "sheetTruncated":
      return `sheet "${p.sheet}" was cut after ${p.rows} rows`;
    case "sheetsEmpty":
      return `empty sheets skipped: ${p.sheets}`;
    default:
      return null;
  }
}

function renderChunk(chunk: Chunk, content: ExtractedContent): string {
  if (content.format === "code") {
    const fence = fenceFor(chunk.text);
    return `${fence}${content.language ?? ""}\n${chunk.text}\n${fence}`;
  }
  return chunk.text;
}

function selectChunks(all: IndexedChunk[], query: string, budget: number, fileCount: number): IndexedChunk[] {
  const size = (chunk: Chunk) => chunk.text.length + HEADER_OVERHEAD;
  if (all.reduce((sum, chunk) => sum + size(chunk), 0) <= budget) return all;

  const ranked = rankChunks(all, query).sort(
    (a, b) =>
      b.score - a.score || a.chunk.position - b.chunk.position || a.chunk.fileIndex - b.chunk.fileIndex,
  );

  const selected = new Set<IndexedChunk>();
  let used = 0;
  const add = (chunk: IndexedChunk) => {
    if (selected.has(chunk) || used + size(chunk) > budget) return;
    selected.add(chunk);
    used += size(chunk);
  };

  // Every file gets at least its best-matching section, then the rest is filled by relevance.
  for (let file = 0; file < fileCount; file++) {
    const best = ranked.find(({ chunk }) => chunk.fileIndex === file);
    if (best) add(best.chunk);
  }
  for (const { chunk } of ranked) add(chunk);

  return [...selected].sort((a, b) => a.fileIndex - b.fileIndex || a.position - b.position);
}

export function buildAttachmentContext(
  attachments: ContextAttachment[],
  query: string,
  budget = ATTACHMENT_CONTEXT_BUDGET_CHARS,
): string | null {
  if (attachments.length === 0) return null;

  const all: IndexedChunk[] = attachments.flatMap(({ content }, fileIndex) =>
    content.chunks.map((chunk, position) => ({ ...chunk, fileIndex, position })),
  );
  const selected = selectChunks(all, query, budget, attachments.length);
  const partial = selected.length < all.length;

  const lines = [
    "## Attached files",
    "The user attached the files listed below to this conversation. Puro's file pipeline has already read them: the text below IS the content of those files (images appear as a description and transcription produced by a vision model). Use it to answer. If something is not in the extracted text, say so instead of guessing. Mention file names, pages, sheets or line numbers when helpful.",
    "",
    "Files:",
    ...attachments.map((attachment, index) => `${index + 1}. ${attachment.name} — ${describeFile(attachment)}`),
  ];

  if (partial) {
    lines.push(
      "",
      `IMPORTANT: the files are too large to include in full. Only ${selected.length} of ${all.length} sections are shown below, selected for relevance to the user's latest question. Do not claim to have read the rest. If the answer may be elsewhere, say so and suggest the user name a page, sheet or section.`,
    );
  }

  attachments.forEach((attachment, fileIndex) => {
    lines.push("", `### File ${fileIndex + 1}: ${attachment.name}`);
    const notes = attachment.content.warnings.map(warningForModel).filter((note): note is string => note !== null);
    if (notes.length) lines.push(`Extraction notes: ${notes.join("; ")}.`);

    const chunks = selected.filter((chunk) => chunk.fileIndex === fileIndex);
    if (chunks.length === 0) lines.push("(no sections of this file fit in the context for this question)");
    for (const chunk of chunks) lines.push("", `[${chunk.ref}]`, renderChunk(chunk, attachment.content));
  });

  return lines.join("\n");
}
