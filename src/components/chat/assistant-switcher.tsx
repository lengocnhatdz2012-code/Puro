"use client";

import { AssistantAvatar } from "@/components/assistant-avatar";
import { ASSISTANT_LIST, type AssistantId } from "@/config/assistants";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";

interface AssistantSwitcherProps {
  value: AssistantId;
  onChange: (id: AssistantId) => void;
}

/** Four assistants, one tap apart. The active one also shows its model. */
export function AssistantSwitcher({ value, onChange }: AssistantSwitcherProps) {
  const t = useT();
  return (
    <div role="group" aria-label={t("header.assistants")} className="flex items-center gap-1 rounded-[1.1rem] bg-surface-2 p-1">
      {ASSISTANT_LIST.map((assistant) => {
        const active = assistant.id === value;
        return (
          <button
            key={assistant.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(assistant.id)}
            title={`${t(`assistant.${assistant.id}.role` as MessageKey)} · ${assistant.modelLabel}`}
            className={`flex items-center gap-2 rounded-[0.8rem] p-1 transition-colors sm:pe-3 ${
              active ? "bg-surface shadow-soft" : "hover:bg-surface-3"
            } ${active ? "pe-3" : ""}`}
          >
            <AssistantAvatar id={assistant.id} size="sm" />
            <span className={`${active ? "block" : "hidden sm:block"} text-start leading-tight`}>
              <span className="block text-[13px] font-bold">{assistant.name}</span>
              <span className="hidden text-[11px] text-fg-muted lg:block">{assistant.modelLabel}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
