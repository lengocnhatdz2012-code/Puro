import WordExtractor from "word-extractor";
import { MAX_FILE_BYTES } from "@/config/processing";

export const runtime = "nodejs";

/** Extracts text from a legacy .doc upload. The file is processed in memory only. */
export async function POST(request: Request) {
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return Response.json({ error: "invalid_form" }, { status: 400 });
  }

  if (!(file instanceof File)) return Response.json({ error: "missing_file" }, { status: 400 });
  if (file.size > MAX_FILE_BYTES) return Response.json({ error: "too_large" }, { status: 413 });

  try {
    const document = await new WordExtractor().extract(Buffer.from(await file.arrayBuffer()));
    const text = [document.getBody(), document.getFootnotes(), document.getEndnotes()]
      .filter((part) => part?.trim())
      .join("\n\n");
    return Response.json({ text });
  } catch {
    return Response.json({ error: "unreadable" }, { status: 422 });
  }
}
