"use client";

import { useState } from "react";
import { ChatHeader } from "@/components/chat/chat-header";
import { Composer } from "@/components/chat/composer";
import { EmptyState } from "@/components/chat/empty-state";
import { MessageList } from "@/components/chat/message-list";
import { FilesDialog } from "@/components/files-dialog";
import { SettingsDialog, type SettingsTab } from "@/components/settings/settings-dialog";
import { Sidebar } from "@/components/sidebar";
import { ThemeEffects } from "@/components/theme-effects";
import { ASSISTANTS } from "@/config/assistants";
import { useChatController } from "@/hooks/use-chat-controller";
import { useDraftAttachments } from "@/hooks/use-draft-attachments";
import { I18nProvider, useT } from "@/i18n/provider";
import { useIsClient, useSettings } from "@/lib/settings/store";

function Workspace() {
  const t = useT();
  const settings = useSettings();
  const chat = useChatController();
  const drafts = useDraftAttachments();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<{ open: boolean; tab: SettingsTab }>({ open: false, tab: "general" });

  const openSettings = (tab: SettingsTab = "general") => setSettingsView({ open: true, tab });
  const hasApiKey = settings.apiKey.trim().length > 0;

  const send = (text: string) => {
    const attachments = drafts.readyDrafts;
    drafts.clearDrafts();
    void chat.send(text, attachments);
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar
        conversations={chat.conversations}
        activeId={chat.activeId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={(id) => void chat.open(id)}
        onNew={chat.startNew}
        onRename={chat.rename}
        onDelete={(id) => void chat.remove(id)}
        onOpenSettings={() => openSettings()}
      />

      <main className="flex min-w-0 flex-1 flex-col bg-bg">
        <ChatHeader
          assistantId={chat.assistantId}
          fileCount={chat.attachments.length}
          onSelectAssistant={chat.selectAssistant}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenFiles={() => setFilesOpen(true)}
        />

        {chat.storageFailed && (
          <p role="alert" className="border-b border-danger/30 bg-danger-soft px-4 py-2 text-center text-[13px] text-danger">
            {t("errors.storage")}
          </p>
        )}

        {!chat.ready ? (
          <div className="flex-1" />
        ) : chat.messages.length === 0 ? (
          <EmptyState assistantId={chat.assistantId} hasApiKey={hasApiKey} onOpenApiSettings={() => openSettings("apiKey")} />
        ) : (
          <MessageList
            messages={chat.messages}
            attachments={chat.attachments}
            isGenerating={chat.isGenerating}
            onRegenerate={() => void chat.regenerate()}
            onOpenFiles={() => setFilesOpen(true)}
            onOpenApiSettings={() => openSettings("apiKey")}
          />
        )}

        <Composer
          assistantName={ASSISTANTS[chat.assistantId].name}
          drafts={drafts.drafts}
          readyCount={drafts.readyDrafts.length}
          isProcessing={drafts.isProcessing}
          isGenerating={chat.isGenerating}
          hasApiKey={hasApiKey}
          onSend={send}
          onStop={chat.stop}
          onAddFiles={drafts.addFiles}
          onRemoveDraft={drafts.removeDraft}
        />
      </main>

      <FilesDialog open={filesOpen} onClose={() => setFilesOpen(false)} attachments={chat.attachments} onRemove={chat.removeAttachment} />
      <SettingsDialog
        open={settingsView.open}
        tab={settingsView.tab}
        onTabChange={(tab) => setSettingsView({ open: true, tab })}
        onClose={() => setSettingsView((view) => ({ ...view, open: false }))}
      />
    </div>
  );
}

/** Puro runs entirely in the browser, so nothing renders until settings are readable. */
export function PuroApp() {
  const isClient = useIsClient();
  if (!isClient) return <div className="min-h-dvh bg-bg" />;

  return (
    <I18nProvider>
      <ThemeEffects />
      <Workspace />
    </I18nProvider>
  );
}
