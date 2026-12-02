"use client";

import { useEffect, useRef } from "react";
import type { ChatMessage, StoredAttachment } from "@/lib/chat/types";
import { MessageItem } from "./message-item";

interface MessageListProps {
  messages: ChatMessage[];
  attachments: StoredAttachment[];
  isGenerating: boolean;
  onRegenerate: () => void;
  onOpenFiles: () => void;
  onOpenApiSettings: () => void;
}

const STICK_THRESHOLD_PX = 140;

export function MessageList({ messages, attachments, isGenerating, onRegenerate, onOpenFiles, onOpenApiSettings }: MessageListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const followEnd = useRef(true);

  // A new message (yours, a reply, or another conversation) always scrolls into view.
  useEffect(() => {
    followEnd.current = true;
  }, [messages.length]);

  // While streaming, keep following the end unless the reader scrolled up.
  useEffect(() => {
    const element = scroller.current;
    if (element && followEnd.current) element.scrollTo({ top: element.scrollHeight });
  }, [messages]);

  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    followEnd.current = element.scrollHeight - element.scrollTop - element.clientHeight < STICK_THRESHOLD_PX;
  };

  return (
    <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-8 pt-6 sm:px-6" style={{ gap: "var(--msg-gap)" }}>
        {messages.map((message, index) => (
          <MessageItem
            key={message.id}
            message={message}
            attachments={message.attachmentIds
              .map((id) => attachments.find((attachment) => attachment.id === id))
              .filter((attachment): attachment is StoredAttachment => Boolean(attachment))}
            isLast={index === messages.length - 1}
            canRegenerate={!isGenerating}
            onRegenerate={onRegenerate}
            onOpenFiles={onOpenFiles}
            onOpenApiSettings={onOpenApiSettings}
          />
        ))}
      </div>
    </div>
  );
}
