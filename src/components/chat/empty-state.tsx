"use client";

import { AssistantAvatar } from "@/components/assistant-avatar";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ASSISTANTS, type AssistantId } from "@/config/assistants";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";

interface EmptyStateProps {
  assistantId: AssistantId;
  hasApiKey: boolean;
  onOpenApiSettings: () => void;
}

export function EmptyState({ assistantId, hasApiKey, onOpenApiSettings }: EmptyStateProps) {
  const t = useT();
  const assistant = ASSISTANTS[assistantId];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-7 px-6 py-10 text-center">
        <LogoMark className="size-16" />
        <div>
          <h1 className="font-serif text-[1.75rem] font-semibold leading-tight sm:text-3xl">{t("empty.title")}</h1>
          <p className="mt-2.5 text-fg-muted">{t("empty.subtitle")}</p>
        </div>

        {hasApiKey ? (
          <section className="w-full rounded-card border border-line bg-surface p-4 text-start shadow-soft" aria-live="polite">
            <div className="flex items-center gap-3">
              <AssistantAvatar id={assistant.id} size="md" />
              <div>
                <p className="font-bold leading-tight">{assistant.name}</p>
                <p className="text-[13px] text-fg-muted">
                  {t(`assistant.${assistant.id}.role` as MessageKey)} · {assistant.modelLabel}
                </p>
              </div>
            </div>
            <p className="mt-3 text-sm">{t(`assistant.${assistant.id}.description` as MessageKey)}</p>
            <p className="mt-2 text-[13px] text-fg-muted">
              <span className="font-bold">{t("empty.bestFor")}:</span> {t(`assistant.${assistant.id}.bestFor` as MessageKey)}
            </p>
          </section>
        ) : (
          <section className="w-full rounded-card border border-line bg-surface p-5 text-start shadow-soft">
            <h2 className="font-serif text-lg font-semibold">{t("empty.noKeyTitle")}</h2>
            <p className="mt-1.5 text-sm text-fg-muted">{t("empty.noKeyBody")}</p>
            <Button variant="primary" className="mt-4" onClick={onOpenApiSettings}>
              {t("empty.noKeyAction")}
            </Button>
          </section>
        )}
      </div>
    </div>
  );
}
