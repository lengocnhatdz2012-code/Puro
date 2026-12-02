import { IMAGE_JPEG_QUALITY } from "@/config/processing";
import { FileProcessingError } from "./errors";

export function canvasToJpegDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/jpeg", IMAGE_JPEG_QUALITY);
}

/** Decode an image, scale it down to `maxSide`, and return it as a JPEG data URL. */
export async function imageToJpegDataUrl(source: Blob, maxSide: number): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new FileProcessingError("corrupted", { format: "image" });
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new FileProcessingError("extractionFailed");
  }
  // JPEG has no alpha channel: paint white first so transparent PNGs stay readable.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasToJpegDataUrl(canvas);
}
