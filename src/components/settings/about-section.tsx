"use client";

import { LogoMark } from "@/components/logo";
import { ASSISTANT_LIST } from "@/config/assistants";
import { resolveModelId } from "@/config/groq";
import { useT } from "@/i18n/provider";
import { useSettings } from "@/lib/settings/store";

export function AboutSection() {
  const t = useT();
  const { modelIds } = useSettings();

  return (
    <div className="space-y-6 p-5">
      <div className="flex items-center gap-4">
        <LogoMark className="size-14" />
        <div>
          <p className="font-serif text-2xl font-semibold">Puro</p>
          <p className="text-sm text-fg-muted">{t("settings.about.creator", { name: "NSkyman (Ngoc Nhat)" })}</p>
        </div>
      </div>
      <p className="text-sm leading-relaxed">{t("settings.about.body")}</p>
      <ul className="divide-y divide-line rounded-card border border-line">
        {ASSISTANT_LIST.map((assistant) => (
          <li key={assistant.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <span className="font-bold">{assistant.name}</span>
            <span className="min-w-0 truncate font-mono text-xs text-fg-muted">{resolveModelId(assistant.id, modelIds)}</span>
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-fg-muted">{t("settings.about.storage")}</p>
    </div>
  );
}
