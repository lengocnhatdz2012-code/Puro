"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import type { DraftAttachment } from "@/hooks/use-draft-attachments";
import { fileErrorMessage, stageLabel } from "@/i18n/describe";
import { useT } from "@/i18n/provider";
import { categoryOfFormat, resolveFileType, type FileFormat } from "@/lib/files/registry";
import { formatBytes } from "@/lib/format";
import type { StoredAttachment } from "@/lib/chat/types";

const CATEGORY_ICON: Record<ReturnType<typeof categoryOfFormat>, IconName> = {
  image: "image",
  spreadsheet: "table",
  code: "code",
  document: "file",
};

function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return blob ? url : null;
}

/** Image thumbnail, or an icon that matches the file category. */
export function FileThumb({ blob, format, className = "size-10" }: { blob: Blob; format: FileFormat | null; className?: string }) {
  const url = useObjectUrl(format === "image" ? blob : null);
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-2 text-fg-muted ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL, not optimisable by next/image
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <Icon name={CATEGORY_ICON[categoryOfFormat(format ?? "text")]} />
      )}
    </span>
  );
}

/** A file waiting in the composer, with live processing status. */
export function DraftChip({ draft, onRemove }: { draft: DraftAttachment; onRemove: () => void }) {
  const t = useT();
  const format = resolveFileType(draft.file.name)?.format ?? null;
  const failed = draft.state === "error" && draft.error;
  const message = failed ? fileErrorMessage(t, draft.error!) : null;

  return (
    <li
      className={`flex w-full max-w-80 items-center gap-2.5 rounded-control border bg-surface py-2 ps-2 pe-1.5 sm:w-auto ${
        failed ? "border-danger/50" : "border-line"
      }`}
    >
      <FileThumb blob={draft.file} format={format} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold" title={draft.file.name}>
          {draft.file.name}
        </p>
        {message ? (
          <p className="line-clamp-3 text-xs text-danger" title={message} role="alert">
            {message}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-fg-muted" aria-live="polite">
            {draft.state === "processing" ? (
              <span className="size-3 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            ) : (
              <Icon name="check" className="size-3.5 text-success" />
            )}
            <span className="truncate">
              {draft.state === "ready" ? `${t("stage.ready")} · ${formatBytes(draft.file.size)}` : stageLabel(t, draft.status)}
            </span>
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("composer.removeFile", { name: draft.file.name })}
        title={t("common.remove")}
        className="grid size-7 shrink-0 place-items-center self-start rounded-md text-fg-subtle transition-colors hover:bg-surface-3 hover:text-fg"
      >
        <Icon name="x" className="size-4" />
      </button>
    </li>
  );
}

/** A file attached to a sent message. Opens the conversation's file list. */
export function FileChip({ attachment, onOpen }: { attachment: StoredAttachment; onOpen: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onOpen}
      title={t("header.files")}
      className="flex max-w-64 items-center gap-2 rounded-control border border-line bg-surface p-1.5 pe-3 text-start transition-colors hover:bg-surface-3"
    >
      <FileThumb blob={attachment.blob} format={attachment.format} className="size-8" />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold">{attachment.name}</span>
        <span className="block text-xs text-fg-muted">{formatBytes(attachment.size)}</span>
      </span>
    </button>
  );
}
