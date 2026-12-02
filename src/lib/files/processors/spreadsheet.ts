import readExcelFile from "read-excel-file/universal";
import { CHUNK_TARGET_CHARS, SPREADSHEET_MAX_ROWS } from "@/config/processing";
import { FileProcessingError } from "../errors";
import { decodeText } from "../text-utils";
import type { Processor, ProcessingWarning, RawChunk } from "../types";

type Table = string[][];

/** Parse CSV text (quotes, escaped quotes, CRLF). The delimiter is detected from the first line. */
export function parseCsv(text: string): Table {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (character: string) => firstLine.split(character).length - 1;
  const delimiter = [",", ";", "\t"].reduce((best, candidate) => (count(candidate) > count(best) ? candidate : best), ",");

  const rows: Table = [];
  let row: string[] = [];
  let field = "";
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (insideQuotes) {
      if (character === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else insideQuotes = false;
      } else field += character;
    } else if (character === '"' && field === "") {
      insideQuotes = true;
    } else if (character === delimiter) {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += character;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === "")) rows.pop();
  return rows;
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso;
  }
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value);
}

const escapeCell = (cell: string) => cell.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

/**
 * Turn one sheet into Markdown table chunks. The header row is repeated in every
 * chunk and each row keeps its spreadsheet row number, so column/row relationships survive.
 */
export function sheetToChunks(sheetName: string, rows: Table, warnings: ProcessingWarning[]): RawChunk[] {
  if (rows.length === 0) return [];
  let table = rows;
  if (table.length > SPREADSHEET_MAX_ROWS) {
    warnings.push({ code: "sheetTruncated", params: { sheet: sheetName, rows: SPREADSHEET_MAX_ROWS } });
    table = table.slice(0, SPREADSHEET_MAX_ROWS);
  }

  const width = Math.max(...table.map((row) => row.length));
  const toLine = (rowNumber: number | string, row: string[]) =>
    `| ${rowNumber} | ${Array.from({ length: width }, (_, i) => escapeCell(row[i] ?? "")).join(" | ")} |`;

  const header = [
    toLine("row", table[0]),
    `| --- | ${Array(width).fill("---").join(" | ")} |`,
  ].join("\n");

  const chunks: RawChunk[] = [];
  let lines: string[] = [];
  let firstRow = 2;
  let length = header.length;

  const flush = (lastRow: number) => {
    if (lines.length === 0) return;
    chunks.push({ ref: `${sheetName} rows ${firstRow}-${lastRow}`, text: `${header}\n${lines.join("\n")}` });
    lines = [];
    length = header.length;
  };

  for (let index = 1; index < table.length; index++) {
    const line = toLine(index + 1, table[index]);
    if (lines.length > 0 && length + line.length > CHUNK_TARGET_CHARS) {
      flush(index);
      firstRow = index + 1;
    }
    lines.push(line);
    length += line.length + 1;
  }
  flush(table.length);

  if (chunks.length === 0) chunks.push({ ref: `${sheetName} header`, text: header });
  return chunks;
}

export const processCsv: Processor = async ({ buffer, fileName, report }) => {
  report({ stage: "extracting" });
  const rows = parseCsv(decodeText(buffer));
  if (rows.length === 0) throw new FileProcessingError("empty");
  const warnings: ProcessingWarning[] = [];
  const sheetName = fileName.replace(/\.[^.]+$/, "");
  return { chunks: sheetToChunks(sheetName, rows, warnings), warnings, details: { sheetNames: [sheetName] } };
};

export const processXlsx: Processor = async ({ buffer, report }) => {
  report({ stage: "extracting" });
  let sheets: { sheet: string; data: unknown[][] }[];
  try {
    sheets = (await readExcelFile(buffer.slice(0))) as typeof sheets;
  } catch {
    throw new FileProcessingError("corrupted", { format: "XLSX" });
  }

  const warnings: ProcessingWarning[] = [];
  const chunks: RawChunk[] = [];
  const emptySheets: string[] = [];

  for (const { sheet, data } of sheets) {
    const rows = data.map((row) => row.map(cellToString));
    while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === "")) rows.pop();
    if (rows.length === 0) emptySheets.push(sheet);
    else chunks.push(...sheetToChunks(sheet, rows, warnings));
  }
  if (emptySheets.length) warnings.push({ code: "sheetsEmpty", params: { sheets: emptySheets.join(", ") } });

  return { chunks, warnings, details: { sheetNames: sheets.map(({ sheet }) => sheet) } };
};
