"use client";

import { memo } from "react";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { ASSISTANTS } from "@/config/assistants";
import { useCopy } from "@/hooks/use-copy";
import { groqErrorMessage } from "@/i18n/describe";
import { useT } from "@/i18n/provider";
import type { ChatMessage, StoredAttachment } from "@/lib/chat/types";
import { FileChip } from "./attachment-chip";
import { Markdown } from "./markdown";

interface MessageItemProps {
  message: ChatMessage;
  attachments: StoredAttachment[];
  isLast: boolean;
  canRegenerate: boolean;
  onRegenerate: () => void;
  onOpenFiles: () => void;
  onOpenApiSettings: () => void;
}

function UserMessage({ message, attachments, onOpenFiles }: Pick<MessageItemProps, "message" | "attachments" | "onOpenFiles">) {
  return (
    <div className="flex flex-col items-end gap-2">
      {attachments.length > 0 && (
        <div className="flex max-w-full flex-wrap justify-end gap-2">
          {attachments.map((attachment) => (
            <FileChip key={attachment.id} attachment={attachment} onOpen={onOpenFiles} />
          ))}
        </div>
      )}
      {message.content && (
        <p className="max-w-[88%] whitespace-pre-wrap rounded-[1.1rem_1.1rem_0.35rem_1.1rem] bg-accent-soft px-4 py-2.5 leading-relaxed [overflow-wrap:anywhere] sm:max-w-[80%]">
          {message.content}
        </p>
      )}
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-1.5 py-2" role="status">
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="thinking-dot size-2 rounded-full bg-fg-subtle" />
      ))}
    </span>
  );
}

function AssistantMessage({ message, isLast, canRegenerate, onRegenerate, onOpenApiSettings }: MessageItemProps) {
  const t = useT();
  const { copied, copy } = useCopy();
  const assistant = message.assistantId ? ASSISTANTS[message.assistantId] : null;
  const isStreaming = message.status === "streaming";
  const error = message.error;
  const needsKey = error?.code === "noApiKey" || error?.code === "invalidKey";
  const showActions = !isStreaming && message.content.length > 0;

  return (
    <div className="flex gap-3">
      {assistant ? <AssistantAvatar id={assistant.id} size="sm" /> : <span className="size-7 shrink-0" />}
      <div className="min-w-0 flex-1">
        {assistant && (
          <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-[13px]">
            <span className="font-bold">{assistant.name}</span>
            <span className="text-fg-subtle" title={message.modelId}>
              {assistant.modelLabel}
            </span>
          </p>
        )}

        {message.content ? <Markdown>{message.content}</Markdown> : isStreaming && <ThinkingDots />}

        {message.status === "stopped" && (
          <p className="mt-2 text-[13px] italic text-fg-muted">{t("message.stopped")}</p>
        )}
        {message.finishReason === "length" && (
          <p className="mt-2 text-[13px] italic text-fg-muted">{t("message.truncated")}</p>
        )}

        {error && (
          <div role="alert" className="mt-3 flex gap-3 rounded-card border border-danger/40 bg-danger-soft p-3.5 text-sm">
            <Icon name="alert" className="mt-0.5 size-5 text-danger" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-danger">{t("message.errorTitle")}</p>
              <p className="mt-0.5">{groqErrorMessage(t, error)}</p>
              {error.detail && (
                <p className="mt-1 break-words text-xs text-fg-muted">{t("errors.detail", { detail: error.detail })}</p>
              )}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {needsKey && (
                  <Button size="sm" variant="primary" onClick={onOpenApiSettings}>
                    {t("empty.noKeyAction")}
                  </Button>
                )}
                {isLast && canRegenerate && (
                  <Button size="sm" icon="refresh" onClick={onRegenerate}>
                    {t("common.retry")}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {showActions && (
          <div className="mt-2 flex items-center gap-1 text-fg-subtle">
            <button
              type="button"
              onClick={() => copy(message.content)}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <Icon name={copied ? "check" : "copy"} className="size-3.5" />
              {copied ? t("message.copied") : t("message.copy")}
            </button>
            {isLast && canRegenerate && !error && (
              <button
                type="button"
                onClick={onRegenerate}
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <Icon name="refresh" className="size-3.5" />
                {t("message.regenerate")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const MessageItem = memo(function MessageItem(props: MessageItemProps) {
  return (
    <article className="animate-rise" data-role={props.message.role}>
      {props.message.role === "user" ? <UserMessage {...props} /> : <AssistantMessage {...props} />}
    </article>
  );
});
