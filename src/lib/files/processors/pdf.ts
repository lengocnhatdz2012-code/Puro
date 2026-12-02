import type { PDFPageProxy } from "pdfjs-dist";
import { PDF_MAX_OCR_PAGES, PDF_MIN_TEXT_CHARS, PDF_OCR_MAX_SIDE } from "@/config/processing";
import { chunkPage } from "../chunking";
import { FileProcessingError, type FileErrorParams } from "../errors";
import { canvasToJpegDataUrl } from "../image-utils";
import type { Processor, ProcessingWarning, RawChunk } from "../types";

/** [1,2,3,5] -> "1-3, 5" */
export function formatPageList(pages: number[]): string {
  const ranges: string[] = [];
  let start = pages[0];
  let previous = pages[0];
  for (let i = 1; i <= pages.length; i++) {
    const page = pages[i];
    if (page === previous + 1) {
      previous = page;
      continue;
    }
    ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
    start = page;
    previous = page;
  }
  return ranges.join(", ");
}

async function renderPageAsJpeg(page: PDFPageProxy): Promise<string> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: PDF_OCR_MAX_SIDE / Math.max(base.width, base.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d");
  if (!context) throw new FileProcessingError("extractionFailed");
  await page.render({ canvas, canvasContext: context, viewport, background: "#ffffff" }).promise;
  return canvasToJpegDataUrl(canvas);
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new FileProcessingError("aborted");
}

/**
 * Text pages are extracted directly. Pages without a text layer (scans) are
 * rendered and read by the vision stage. Every page is accounted for: pages
 * that could not be read are reported as warnings, never silently dropped.
 */
export const processPdf: Processor = async ({ buffer, vision, signal, report }) => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

  report({ stage: "reading" });
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) });
  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (error) {
    await loadingTask.destroy().catch(() => undefined);
    const name = error instanceof Error ? error.name : "";
    throw new FileProcessingError(name === "PasswordException" ? "passwordProtected" : "corrupted", {
      format: "PDF",
    });
  }

  const pageCount = pdf.numPages;
  const textByPage = new Map<number, string>();
  const scannedPages: number[] = [];
  const pageObjects = new Map<number, PDFPageProxy>();

  try {
    for (let number = 1; number <= pageCount; number++) {
      throwIfAborted(signal);
      report({ stage: "extracting", progress: { kind: "page", current: number, total: pageCount } });
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (text.length >= PDF_MIN_TEXT_CHARS) {
        textByPage.set(number, text);
        page.cleanup();
      } else {
        scannedPages.push(number);
        pageObjects.set(number, page);
      }
    }

    const warnings: ProcessingWarning[] = [];
    let lastFailure: FileErrorParams = {};

    if (scannedPages.length > 0 && !vision) {
      warnings.push({ code: "pdfOcrNoKey", params: { pages: formatPageList(scannedPages) } });
    } else if (vision && scannedPages.length > 0) {
      const toRead = scannedPages.slice(0, PDF_MAX_OCR_PAGES);
      const skipped = scannedPages.slice(PDF_MAX_OCR_PAGES);
      const failed: number[] = [];

      for (const [index, number] of toRead.entries()) {
        throwIfAborted(signal);
        report({ stage: "analyzing", progress: { kind: "ocrPage", current: index + 1, total: toRead.length } });
        try {
          const dataUrl = await renderPageAsJpeg(pageObjects.get(number)!);
          const text = await vision.read(dataUrl, "scannedPage");
          if (text.trim()) textByPage.set(number, text.trim());
          else failed.push(number);
        } catch (error) {
          if (error instanceof FileProcessingError && error.code === "aborted") throw error;
          failed.push(number);
          if (error instanceof FileProcessingError) lastFailure = error.params;
        }
      }

      if (failed.length) warnings.push({ code: "pdfOcrFailed", params: { pages: formatPageList(failed) } });
      if (skipped.length) {
        warnings.push({ code: "pdfOcrSkipped", params: { pages: formatPageList(skipped), max: PDF_MAX_OCR_PAGES } });
      }
    }

    if (textByPage.size === 0) {
      if (scannedPages.length > 0 && !vision) throw new FileProcessingError("noApiKey");
      if (scannedPages.length > 0) throw new FileProcessingError("ocrFailed", lastFailure);
      throw new FileProcessingError("noContent");
    }

    report({ stage: "preparing" });
    const chunks: RawChunk[] = [...textByPage.entries()]
      .sort(([a], [b]) => a - b)
      .flatMap(([page, text]) => chunkPage(page, text));
    return { chunks, warnings, details: { pageCount } };
  } finally {
    await loadingTask.destroy();
  }
};
