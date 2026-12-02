"use client";

import { useMemo, useState } from "react";
import { FileThumb } from "@/components/chat/attachment-chip";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import { PREVIEW_CHARS } from "@/config/processing";
import { warningMessage } from "@/i18n/describe";
import { useT } from "@/i18n/provider";
import type { StoredAttachment } from "@/lib/chat/types";
import { formatBytes } from "@/lib/format";

interface FilesDialogProps {
  open: boolean;
  onClose: () => void;
  attachments: StoredAttachment[];
  onRemove: (id: string) => void;
}

function FileRow({ attachment, onRemove }: { attachment: StoredAttachment; onRemove: () => void }) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const { content } = attachment;

  const preview = useMemo(() => {
    const full = content.chunks.map((chunk) => `[${chunk.ref}]\n${chunk.text}`).join("\n\n");
    return { text: full.slice(0, PREVIEW_CHARS), cut: full.length > PREVIEW_CHARS };
  }, [content]);

  return (
    <li className="rounded-card border border-line bg-surface p-3">
      <div className="flex items-start gap-3">
        <FileThumb blob={attachment.blob} format={attachment.format} className="size-12" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold" title={attachment.name}>
            {attachment.name}
          </p>
          <p className="text-xs text-fg-muted">
            {formatBytes(attachment.size)} · {t("files.stats", { characters: content.characters.toLocaleString(), sections: content.chunks.length })}
          </p>
        </div>
        <IconButton icon="trash" label={t("files.remove")} onClick={onRemove} />
      </div>

      {content.warnings.length > 0 && (
        <ul className="mt-3 space-y-1.5 rounded-control bg-surface-2 p-2.5">
          {content.warnings.map((warning, index) => (
            <li key={index} className="flex gap-2 text-[13px]">
              <Icon name="alert" className="mt-0.5 size-4 text-danger" />
              <span>{warningMessage(t, warning)}</span>
            </li>
          ))}
        </ul>
      )}

      <Button variant="ghost" size="sm" className="mt-2 -ms-2" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
        {expanded ? t("files.hide") : t("files.show")}
      </Button>
      {expanded && (
        <div className="mt-2 space-y-2">
          {attachment.format === "image" && <p className="text-xs text-fg-muted">{t("files.imageNote")}</p>}
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-control bg-surface-2 p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
            {preview.text}
          </pre>
          {preview.cut && <p className="text-xs text-fg-muted">{t("files.previewCut", { count: PREVIEW_CHARS.toLocaleString() })}</p>}
        </div>
      )}
    </li>
  );
}

export function FilesDialog({ open, onClose, attachments, onRemove }: FilesDialogProps) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={t("files.title")} size="lg">
      <div className="space-y-4 p-5">
        <p className="text-sm text-fg-muted">{t("files.description")}</p>
        {attachments.length === 0 ? (
          <p className="rounded-card border border-dashed border-line p-6 text-center text-sm text-fg-muted">{t("files.empty")}</p>
        ) : (
          <ul className="space-y-3">
            {attachments.map((attachment) => (
              <FileRow key={attachment.id} attachment={attachment} onRemove={() => onRemove(attachment.id)} />
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
