"use client";

import { useRef, useState } from "react";
import { Wordmark } from "@/components/logo";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useT } from "@/i18n/provider";
import type { Conversation } from "@/lib/chat/types";

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  /** Mobile drawer state; on desktop the sidebar is always visible. */
  open: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
}

const CREATOR_NAME = "NSkyman (Ngoc Nhat)";

function RenameField({ initial, onCommit, onCancel }: { initial: string; onCommit: (title: string) => void; onCancel: () => void }) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const cancelled = useRef(false);

  return (
    <input
      autoFocus
      value={value}
      maxLength={80}
      aria-label={t("conversation.renameLabel")}
      onChange={(event) => setValue(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={() => (cancelled.current ? onCancel() : onCommit(value))}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") onCommit(value);
        if (event.key === "Escape") {
          cancelled.current = true;
          onCancel();
        }
      }}
      className="h-9 w-full rounded-control border border-accent bg-surface px-3 text-sm outline-none"
    />
  );
}

export function Sidebar({ conversations, activeId, open, onClose, onSelect, onNew, onRename, onDelete, onOpenSettings }: SidebarProps) {
  const t = useT();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null);

  const titleOf = (conversation: Conversation) => conversation.title || t("sidebar.untitled");

  return (
    <>
      {open && <button type="button" aria-label={t("sidebar.close")} onClick={onClose} className="fixed inset-0 z-30 bg-fg/30 md:hidden" />}

      <aside
        className={`fixed inset-y-0 start-0 z-40 flex w-72 flex-col border-e border-line bg-surface-2 transition-[transform,visibility] duration-200 md:static md:z-auto md:translate-x-0 ${
          open ? "translate-x-0" : "max-md:invisible max-md:-translate-x-full max-md:rtl:translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <Wordmark />
          <IconButton icon="x" label={t("sidebar.close")} onClick={onClose} className="md:hidden" />
        </div>

        <div className="px-3">
          <Button
            variant="secondary"
            icon="plus"
            className="w-full justify-start"
            onClick={() => {
              onNew();
              onClose();
            }}
          >
            {t("sidebar.newChat")}
          </Button>
        </div>

        <nav aria-label={t("sidebar.conversations")} className="mt-4 min-h-0 flex-1 overflow-y-auto px-3">
          <h2 className="px-3 pb-1.5 text-xs font-bold uppercase tracking-wide text-fg-subtle">{t("sidebar.conversations")}</h2>
          {conversations.length === 0 ? (
            <p className="px-3 py-2 text-[13px] text-fg-muted">{t("sidebar.empty")}</p>
          ) : (
            <ul className="space-y-0.5 pb-3">
              {conversations.map((conversation) => (
                <li key={conversation.id} className="group relative">
                  {renamingId === conversation.id ? (
                    <RenameField
                      initial={conversation.title}
                      onCancel={() => setRenamingId(null)}
                      onCommit={(title) => {
                        if (title.trim()) onRename(conversation.id, title);
                        setRenamingId(null);
                      }}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-current={conversation.id === activeId ? "page" : undefined}
                        onClick={() => {
                          onSelect(conversation.id);
                          onClose();
                        }}
                        className={`block w-full truncate rounded-control px-3 py-2 text-start text-sm transition-colors group-focus-within:pe-[4.5rem] group-hover:pe-[4.5rem] pointer-coarse:pe-[4.5rem] ${
                          conversation.id === activeId ? "bg-surface font-semibold shadow-soft" : "hover:bg-surface-3"
                        }`}
                      >
                        {titleOf(conversation)}
                      </button>
                      <span className="absolute end-1 top-1/2 flex -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                        <IconButton icon="pencil" label={t("conversation.rename")} onClick={() => setRenamingId(conversation.id)} className="size-8" />
                        <IconButton icon="trash" label={t("conversation.delete")} onClick={() => setPendingDelete(conversation)} className="size-8" />
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </nav>

        <footer className="border-t border-line p-3">
          <Button variant="ghost" icon="settings" className="w-full justify-start" onClick={() => { onOpenSettings(); onClose(); }}>
            {t("sidebar.settings")}
          </Button>
          <p className="mt-1.5 px-3 text-xs text-fg-subtle">{t("sidebar.madeBy", { name: CREATOR_NAME })}</p>
        </footer>
      </aside>

      <Dialog open={pendingDelete !== null} onClose={() => setPendingDelete(null)} title={t("conversation.deleteTitle")} size="sm">
        <div className="space-y-5 p-5">
          <p className="text-sm text-fg-muted">{t("conversation.deleteBody", { title: pendingDelete ? titleOf(pendingDelete) : "" })}</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setPendingDelete(null)}>{t("common.cancel")}</Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                if (pendingDelete) onDelete(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              {t("common.delete")}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
