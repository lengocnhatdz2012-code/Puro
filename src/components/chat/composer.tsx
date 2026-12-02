"use client";

import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react";
import { IconButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { MAX_FILES_PER_MESSAGE } from "@/config/processing";
import type { DraftAttachment } from "@/hooks/use-draft-attachments";
import { useT } from "@/i18n/provider";
import { ACCEPT_ATTRIBUTE } from "@/lib/files/registry";
import { DraftChip } from "./attachment-chip";

interface ComposerProps {
  assistantName: string;
  drafts: DraftAttachment[];
  readyCount: number;
  isProcessing: boolean;
  isGenerating: boolean;
  hasApiKey: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Returns false when some files were rejected by the per-message limit. */
  onAddFiles: (files: File[]) => boolean;
  onRemoveDraft: (id: string) => void;
}

const MAX_TEXTAREA_HEIGHT_PX = 220;

export function Composer(props: ComposerProps) {
  const { assistantName, drafts, readyCount, isProcessing, isGenerating, hasApiKey, onSend, onStop, onAddFiles, onRemoveDraft } = props;
  const t = useT();
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT_PX)}px`;
  }, [text]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const hasContent = text.trim().length > 0 || readyCount > 0;
  const blockedReason = !hasApiKey
    ? t("errors.groq.noApiKey")
    : isProcessing
      ? t("composer.processing")
      : null;
  const canSend = hasContent && !blockedReason;

  const submit = () => {
    if (!canSend || isGenerating) return;
    onSend(text);
    setText("");
  };

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    if (!onAddFiles(files)) setNotice(t("composer.tooMany", { max: MAX_FILES_PER_MESSAGE }));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Never send while an IME (Japanese, Chinese, Korean…) is still composing.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submit();
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (event.clipboardData.files.length === 0) return;
    event.preventDefault();
    addFiles(Array.from(event.clipboardData.files));
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  };

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-6 sm:pb-5">
      {notice && (
        <p role="status" className="mb-2 rounded-control bg-surface-3 px-3 py-2 text-[13px] text-fg-muted">
          {notice}
        </p>
      )}
      <div
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`relative rounded-[1.25rem] border bg-surface shadow-soft transition-colors focus-within:border-accent ${
          dragging ? "border-accent bg-accent-soft" : "border-line"
        }`}
      >
        {dragging && (
          <p className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[1.25rem] bg-accent-soft/90 text-sm font-bold text-accent-text">
            {t("composer.drop")}
          </p>
        )}

        {drafts.length > 0 && (
          <ul className="flex flex-wrap gap-2 px-3 pt-3">
            {drafts.map((draft) => (
              <DraftChip key={draft.id} draft={draft} onRemove={() => onRemoveDraft(draft.id)} />
            ))}
          </ul>
        )}

        <div className="flex items-end gap-1.5 p-2">
          <input ref={fileInput} type="file" multiple accept={ACCEPT_ATTRIBUTE} onChange={onPickFiles} className="hidden" tabIndex={-1} />
          <IconButton icon="paperclip" label={t("composer.attach")} onClick={() => fileInput.current?.click()} className="size-10" />
          <textarea
            ref={textarea}
            value={text}
            rows={1}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            placeholder={t("composer.placeholder", { name: assistantName })}
            aria-label={t("composer.placeholder", { name: assistantName })}
            className="max-h-56 min-h-10 flex-1 resize-none bg-transparent px-1.5 py-2.5 leading-normal outline-none placeholder:text-fg-subtle"
          />
          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={t("composer.stop")}
              title={t("composer.stop")}
              className="grid size-10 shrink-0 place-items-center rounded-control bg-fg text-bg transition-opacity hover:opacity-85"
            >
              <Icon name="stop" className="size-[18px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!canSend}
              aria-label={t("composer.send")}
              title={blockedReason ?? t("composer.send")}
              className="grid size-10 shrink-0 place-items-center rounded-control bg-accent text-accent-fg transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Icon name="send" />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 hidden text-center text-xs text-fg-subtle sm:block">{t("composer.hint")}</p>
    </div>
  );
}
