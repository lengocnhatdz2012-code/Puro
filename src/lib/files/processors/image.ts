import { IMAGE_MAX_SIDE } from "@/config/processing";
import { splitText } from "../chunking";
import { FileProcessingError } from "../errors";
import { imageToJpegDataUrl } from "../image-utils";
import type { Processor } from "../types";

/** Images are described and transcribed by the internal vision stage. */
export const processImage: Processor = async ({ file, vision, report }) => {
  if (!vision) throw new FileProcessingError("noApiKey");

  report({ stage: "reading" });
  const dataUrl = await imageToJpegDataUrl(file, IMAGE_MAX_SIDE);

  report({ stage: "analyzing" });
  const analysis = await vision.read(dataUrl, "image");

  const parts = splitText(analysis);
  return {
    chunks: parts.map((text, index) => ({
      ref: parts.length > 1 ? `image analysis (part ${index + 1}/${parts.length})` : "image analysis",
      text,
    })),
    warnings: [],
  };
};
