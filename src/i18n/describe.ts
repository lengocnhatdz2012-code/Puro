import type { FileProcessingError } from "@/lib/files/errors";
import type { ProcessingStatus, ProcessingWarning } from "@/lib/files/types";
import type { MessageError } from "@/lib/chat/types";
import type { MessageKey, Translate } from "./translate";

/** Turn typed errors, warnings and statuses into localised sentences. */

export function groqErrorMessage(t: Translate, error: Pick<MessageError, "code" | "model" | "retryAfterSeconds">): string {
  if (error.code === "rateLimit" && error.retryAfterSeconds) {
    return t("errors.groq.rateLimitWait", { seconds: error.retryAfterSeconds });
  }
  return t(`errors.groq.${error.code}` as MessageKey, { model: error.model });
}

export function fileErrorMessage(t: Translate, error: Pick<FileProcessingError, "code" | "params">): string {
  const { groqCode, ...params } = error.params;
  const base = t(`errors.file.${error.code}` as MessageKey, params);
  return groqCode ? `${base} ${groqErrorMessage(t, { code: groqCode })}` : base;
}

export function warningMessage(t: Translate, warning: ProcessingWarning): string {
  return t(`warnings.${warning.code}` as MessageKey, warning.params);
}

export function stageLabel(t: Translate, status: ProcessingStatus): string {
  if (status.progress) {
    const { kind, current, total } = status.progress;
    return t(kind === "page" ? "stage.page" : "stage.ocrPage", { current, total });
  }
  return t(`stage.${status.stage}` as MessageKey);
}
