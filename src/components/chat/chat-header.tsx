"use client";

import { Button, IconButton } from "@/components/ui/button";
import type { AssistantId } from "@/config/assistants";
import { useT } from "@/i18n/provider";
import { AssistantSwitcher } from "./assistant-switcher";

interface ChatHeaderProps {
  assistantId: AssistantId;
  fileCount: number;
  onSelectAssistant: (id: AssistantId) => void;
  onOpenSidebar: () => void;
  onOpenFiles: () => void;
}

export function ChatHeader({ assistantId, fileCount, onSelectAssistant, onOpenSidebar, onOpenFiles }: ChatHeaderProps) {
  const t = useT();
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2.5 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <IconButton icon="menu" label={t("sidebar.open")} onClick={onOpenSidebar} className="md:hidden" />
        <AssistantSwitcher value={assistantId} onChange={onSelectAssistant} />
      </div>
      <Button variant="ghost" size="sm" icon="folder" onClick={onOpenFiles} title={t("files.title")}>
        <span className="hidden sm:inline">{t("header.files")}</span>
        {fileCount > 0 && (
          <span className="grid min-w-5 place-items-center rounded-full bg-accent-soft px-1.5 text-xs font-bold text-accent-text">
            {fileCount}
          </span>
        )}
      </Button>
    </header>
  );
}
