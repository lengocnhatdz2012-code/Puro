/** Limits and tuning values for the universal file-processing pipeline. */

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 8;
/** Hard cap on extracted characters kept per file. */
export const MAX_EXTRACTED_CHARS = 2_000_000;

/** Preferred and maximum chunk sizes (characters). */
export const CHUNK_TARGET_CHARS = 3000;
export const CHUNK_MAX_CHARS = 4500;

/** Images: longest side and JPEG quality sent to the vision model. */
export const IMAGE_MAX_SIDE = 1800;
export const IMAGE_JPEG_QUALITY = 0.88;

/** PDFs: pages with less text than this are treated as scanned. */
export const PDF_MIN_TEXT_CHARS = 20;
export const PDF_MAX_OCR_PAGES = 30;
export const PDF_OCR_MAX_SIDE = 1600;

export const SPREADSHEET_MAX_ROWS = 50_000;

/** How much attached-file text may be placed in a single request. */
export const ATTACHMENT_CONTEXT_BUDGET_CHARS = 40_000;
/** How much earlier conversation text may be placed in a single request. */
export const HISTORY_BUDGET_CHARS = 48_000;

/** Characters of extracted text shown in the file preview. */
export const PREVIEW_CHARS = 6000;
