import { FileProcessingError } from "./errors";

/** Decode bytes as text, honouring BOMs, and reject data that is clearly binary. */
export function decodeText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";

  const text = new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/, "");
  if (encoding === "utf-8") {
    const sample = text.slice(0, 8000);
    let nulls = 0;
    for (let i = 0; i < sample.length; i++) if (sample.charCodeAt(i) === 0) nulls++;
    if (nulls > 0 && nulls / sample.length > 0.01) throw new FileProcessingError("corrupted");
  }
  return text;
}

/** A Markdown fence that cannot be closed by anything inside `text`. */
export function fenceFor(text: string): string {
  const longestRun = (text.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
  return "`".repeat(Math.max(3, longestRun + 1));
}
