"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resolveModelId } from "@/config/groq";
import { MAX_FILES_PER_MESSAGE } from "@/config/processing";
import { FileProcessingError } from "@/lib/files/errors";
import { processFile } from "@/lib/files/pipeline";
import type { ExtractedContent, ProcessingStatus } from "@/lib/files/types";
import { createId } from "@/lib/format";
import { getSettings } from "@/lib/settings/store";

export interface DraftAttachment {
  id: string;
  file: File;
  state: "processing" | "ready" | "error";
  status: ProcessingStatus;
  content?: ExtractedContent;
  error?: Pick<FileProcessingError, "code" | "params">;
}

export type ReadyDraft = DraftAttachment & { content: ExtractedContent };

export const isReady = (draft: DraftAttachment): draft is ReadyDraft => draft.state === "ready" && !!draft.content;

/**
 * Files chosen for the next message. Each file is processed independently and
 * immediately, so the user sees its status before sending.
 */
export function useDraftAttachments() {
  const [drafts, setDrafts] = useState<DraftAttachment[]>([]);
  const draftsRef = useRef<DraftAttachment[]>([]);
  const controllers = useRef(new Map<string, AbortController>());

  const update = useCallback((change: (current: DraftAttachment[]) => DraftAttachment[]) => {
    draftsRef.current = change(draftsRef.current);
    setDrafts(draftsRef.current);
  }, []);

  const patch = useCallback(
    (id: string, changes: Partial<DraftAttachment>) =>
      update((current) => current.map((draft) => (draft.id === id ? { ...draft, ...changes } : draft))),
    [update],
  );

  const start = useCallback(
    (draft: DraftAttachment) => {
      const settings = getSettings();
      const controller = new AbortController();
      controllers.current.set(draft.id, controller);

      processFile(draft.file, {
        apiKey: settings.apiKey,
        visionModelId: resolveModelId("vision", settings.modelIds),
        signal: controller.signal,
        onStatus: (status) => patch(draft.id, { status }),
      })
        .then((content) => patch(draft.id, { state: "ready", content, status: { stage: "ready" } }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const failure =
            error instanceof FileProcessingError ? error : new FileProcessingError("extractionFailed", { name: draft.file.name });
          patch(draft.id, { state: "error", error: { code: failure.code, params: failure.params } });
        })
        .finally(() => controllers.current.delete(draft.id));
    },
    [patch],
  );

  /** Returns false when some files were not accepted because of the per-message limit. */
  const addFiles = useCallback(
    (files: File[]): boolean => {
      const room = Math.max(0, MAX_FILES_PER_MESSAGE - draftsRef.current.length);
      const accepted = files.slice(0, room);
      const added = accepted.map<DraftAttachment>((file) => ({
        id: createId(),
        file,
        state: "processing",
        status: { stage: "uploading" },
      }));
      update((current) => [...current, ...added]);
      added.forEach(start);
      return accepted.length === files.length;
    },
    [start, update],
  );

  const removeDraft = useCallback(
    (id: string) => {
      controllers.current.get(id)?.abort();
      update((current) => current.filter((draft) => draft.id !== id));
    },
    [update],
  );

  /** Forget all drafts after they were sent (processing is already complete). */
  const clearDrafts = useCallback(() => update(() => []), [update]);

  useEffect(() => {
    const active = controllers.current;
    return () => active.forEach((controller) => controller.abort());
  }, []);

  return {
    drafts,
    addFiles,
    removeDraft,
    clearDrafts,
    isProcessing: drafts.some((draft) => draft.state === "processing"),
    readyDrafts: drafts.filter(isReady),
  };
}
