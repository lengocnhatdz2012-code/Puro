/**
 * Supported file types. To support a new format, add an entry here and a
 * processor in `processors/index.ts`.
 */

export type FileFormat = "pdf" | "docx" | "doc" | "text" | "markdown" | "csv" | "xlsx" | "image" | "code";
export type FileCategory = "document" | "spreadsheet" | "image" | "code";

export interface FileTypeDefinition {
  format: FileFormat;
  category: FileCategory;
  /** Programming language name, for code files. */
  language?: string;
}

export const FILE_TYPES: Record<string, FileTypeDefinition> = {
  pdf: { format: "pdf", category: "document" },
  doc: { format: "doc", category: "document" },
  docx: { format: "docx", category: "document" },
  txt: { format: "text", category: "document" },
  md: { format: "markdown", category: "document" },
  csv: { format: "csv", category: "spreadsheet" },
  xlsx: { format: "xlsx", category: "spreadsheet" },
  png: { format: "image", category: "image" },
  jpg: { format: "image", category: "image" },
  jpeg: { format: "image", category: "image" },
  webp: { format: "image", category: "image" },
  cpp: { format: "code", category: "code", language: "cpp" },
  c: { format: "code", category: "code", language: "c" },
  py: { format: "code", category: "code", language: "python" },
  js: { format: "code", category: "code", language: "javascript" },
  ts: { format: "code", category: "code", language: "typescript" },
  html: { format: "code", category: "code", language: "html" },
  css: { format: "code", category: "code", language: "css" },
  json: { format: "code", category: "code", language: "json" },
};

export const ACCEPT_ATTRIBUTE = Object.keys(FILE_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

export const SUPPORTED_EXTENSIONS_LABEL = Object.keys(FILE_TYPES)
  .map((extension) => extension.toUpperCase())
  .join(", ");

export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

export function resolveFileType(fileName: string): (FileTypeDefinition & { extension: string }) | null {
  const extension = getExtension(fileName);
  const definition = FILE_TYPES[extension];
  return definition ? { ...definition, extension } : null;
}

export function categoryOfFormat(format: FileFormat): FileCategory {
  switch (format) {
    case "image":
      return "image";
    case "csv":
    case "xlsx":
      return "spreadsheet";
    case "code":
      return "code";
    default:
      return "document";
  }
}
