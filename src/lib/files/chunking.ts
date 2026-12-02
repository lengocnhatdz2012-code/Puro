import { CHUNK_MAX_CHARS, CHUNK_TARGET_CHARS } from "@/config/processing";
import type { RawChunk } from "./types";

/** Find a natural place to cut `text` at or before `max` characters. */
function findCut(text: string, max: number): number {
  const window = text.slice(0, max);
  const newline = window.lastIndexOf("\n");
  if (newline > max * 0.5) return newline + 1;
  const sentence = Math.max(
    window.lastIndexOf(". "),
    window.lastIndexOf("! "),
    window.lastIndexOf("? "),
    window.lastIndexOf("。"),
    window.lastIndexOf("！"),
    window.lastIndexOf("？"),
  );
  if (sentence > max * 0.5) return sentence + 1;
  const last = window.charCodeAt(max - 1);
  return last >= 0xd800 && last <= 0xdbff ? max - 1 : max; // never split a surrogate pair
}

function hardSplit(text: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = findCut(rest, max);
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut);
  }
  if (rest.trim()) pieces.push(rest.trim());
  return pieces.filter(Boolean);
}

/** Split prose into chunks of roughly CHUNK_TARGET_CHARS, along paragraph borders. */
export function splitText(text: string, target = CHUNK_TARGET_CHARS): string[] {
  const chunks: string[] = [];
  let current = "";
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };

  for (const paragraph of text.split(/\n{2,}/)) {
    if (paragraph.length > CHUNK_MAX_CHARS) {
      flush();
      chunks.push(...hardSplit(paragraph, target));
      continue;
    }
    if (current && current.length + paragraph.length + 2 > target) flush();
    current += (current ? "\n\n" : "") + paragraph;
  }
  flush();
  return chunks;
}

/** Add " (part n)" to refs when one logical section was split into several chunks. */
function labelParts(ref: string, parts: string[], page?: number): RawChunk[] {
  return parts.map((text, index) => ({
    ref: parts.length > 1 ? `${ref} (part ${index + 1}/${parts.length})` : ref,
    text,
    ...(page !== undefined && { page }),
  }));
}

/** Plain text: numbered sections. */
export function chunkPlainText(text: string): RawChunk[] {
  const parts = splitText(text);
  return parts.map((part, index) => ({ ref: `section ${index + 1}/${parts.length}`, text: part }));
}

/** Text that belongs to one page. */
export function chunkPage(page: number, text: string): RawChunk[] {
  return labelParts(`page ${page}`, splitText(text), page);
}

/** Markdown: one group of chunks per heading section (headings inside code fences are ignored). */
export function chunkMarkdown(markdown: string): RawChunk[] {
  const sections: { heading: string; lines: string[] }[] = [{ heading: "start", lines: [] }];
  let insideFence = false;

  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) insideFence = !insideFence;
    const heading = !insideFence ? line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/) : null;
    if (heading) sections.push({ heading: heading[1], lines: [line] });
    else sections[sections.length - 1].lines.push(line);
  }

  return sections.flatMap((section) => {
    const body = section.lines.join("\n").trim();
    return body ? labelParts(section.heading, splitText(body)) : [];
  });
}

/** Source code: chunks of whole lines, referenced by line numbers. Text is never altered. */
export function chunkLines(source: string): RawChunk[] {
  const lines = source.split("\n");
  const chunks: RawChunk[] = [];
  let start = 0;
  let length = 0;

  const flush = (endExclusive: number) => {
    if (endExclusive <= start) return;
    const text = lines.slice(start, endExclusive).join("\n");
    if (text.trim()) chunks.push({ ref: `lines ${start + 1}-${endExclusive}`, text });
    start = endExclusive;
    length = 0;
  };

  lines.forEach((line, index) => {
    if (line.length > CHUNK_MAX_CHARS) {
      // e.g. minified code: slice the single line into several chunks
      flush(index);
      for (let offset = 0, part = 1; offset < line.length; offset += CHUNK_TARGET_CHARS, part++) {
        chunks.push({ ref: `line ${index + 1} (part ${part})`, text: line.slice(offset, offset + CHUNK_TARGET_CHARS) });
      }
      start = index + 1;
      return;
    }
    if (length + line.length + 1 > CHUNK_TARGET_CHARS) flush(index);
    length += line.length + 1;
  });
  flush(lines.length);
  return chunks;
}
