"use client";

import { useState } from "react";
import { AssistantAvatar } from "@/components/assistant-avatar";
import { Button } from "@/components/ui/button";
import { ASSISTANT_LIST, ASSISTANTS, type AssistantId } from "@/config/assistants";
import { getDefaultModelId, resolveModelId, VISION_MODEL, type ModelSlot } from "@/config/groq";
import { groqErrorMessage } from "@/i18n/describe";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { listModels } from "@/lib/groq/client";
import { toGroqError } from "@/lib/groq/errors";
import { updateSettings, useSettings } from "@/lib/settings/store";
import { FIELD_CLASS, SettingBlock } from "./controls";

interface ModelFieldProps {
  slot: ModelSlot;
  /** Model IDs the API key can use, or null before the first check. */
  availableIds: Set<string> | null;
}

/** Editable Groq model ID with an honest availability badge. */
function ModelField({ slot, availableIds }: ModelFieldProps) {
  const t = useT();
  const settings = useSettings();
  const effectiveId = resolveModelId(slot, settings.modelIds);
  const hasOverride = Boolean(settings.modelIds[slot]?.trim());

  const status = availableIds === null ? "unchecked" : availableIds.has(effectiveId) ? "available" : "unavailable";
  const badgeStyle = {
    unchecked: "bg-surface-3 text-fg-muted",
    available: "bg-accent-soft text-success",
    unavailable: "bg-danger-soft text-danger",
  }[status];

  const setId = (value: string) => {
    const next = { ...settings.modelIds };
    if (value.trim()) next[slot] = value;
    else delete next[slot];
    updateSettings({ modelIds: next });
  };

  return (
    <div className="space-y-2">
      <label className="flex items-center justify-between gap-3 text-[13px] font-bold">
        {t("settings.assistants.modelId")}
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeStyle}`}>
          {t(`settings.assistants.${status}` as MessageKey)}
        </span>
      </label>
      <div className="flex gap-2">
        <input
          value={settings.modelIds[slot] ?? ""}
          onChange={(event) => setId(event.target.value)}
          placeholder={getDefaultModelId(slot)}
          spellCheck={false}
          autoCapitalize="off"
          className={`${FIELD_CLASS} font-mono`}
        />
        <Button variant="ghost" disabled={!hasOverride} onClick={() => setId("")}>
          {t("settings.assistants.modelReset")}
        </Button>
      </div>
    </div>
  );
}

function PromptEditor({ assistantId }: { assistantId: AssistantId }) {
  const t = useT();
  const settings = useSettings();
  const defaults = ASSISTANTS[assistantId].defaultSystemPrompt;
  const saved = settings.systemPrompts[assistantId] ?? defaults;
  const [draft, setDraft] = useState(saved);
  const [justSaved, setJustSaved] = useState(false);

  const store = (prompt: string) => {
    const next = { ...settings.systemPrompts };
    if (prompt.trim() === defaults.trim()) delete next[assistantId];
    else next[assistantId] = prompt.trim();
    updateSettings({ systemPrompts: next });
  };

  return (
    <SettingBlock title={t("settings.assistants.prompt")} help={t("settings.assistants.promptHelp")}>
      <textarea
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setJustSaved(false);
        }}
        rows={9}
        aria-label={t("settings.assistants.prompt")}
        className="w-full resize-y rounded-control border border-line bg-surface p-3 text-sm leading-relaxed outline-none focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          disabled={!draft.trim() || draft.trim() === saved.trim()}
          onClick={() => {
            store(draft);
            setJustSaved(true);
          }}
        >
          {t("common.save")}
        </Button>
        <Button
          disabled={draft.trim() === defaults.trim() && saved.trim() === defaults.trim()}
          onClick={() => {
            store(defaults);
            setDraft(defaults);
            setJustSaved(false);
          }}
        >
          {t("settings.assistants.restore")}
        </Button>
        <span className="text-[13px] text-fg-muted" aria-live="polite">
          {draft.trim() !== saved.trim()
            ? t("settings.assistants.unsaved")
            : justSaved
              ? t("settings.assistants.saved")
              : saved.trim() !== defaults.trim()
                ? t("settings.assistants.edited")
                : ""}
        </span>
      </div>
    </SettingBlock>
  );
}

export function AssistantsSection() {
  const t = useT();
  const settings = useSettings();
  const [selected, setSelected] = useState<AssistantId>("mate");
  const [availableIds, setAvailableIds] = useState<Set<string> | null>(null);
  const [check, setCheck] = useState<{ kind: "idle" | "running" } | { kind: "error"; message: string }>({ kind: "idle" });

  const runCheck = async () => {
    if (!settings.apiKey) {
      setCheck({ kind: "error", message: t("settings.assistants.needKey") });
      return;
    }
    setCheck({ kind: "running" });
    try {
      setAvailableIds(new Set(await listModels(settings.apiKey)));
      setCheck({ kind: "idle" });
    } catch (error) {
      setCheck({ kind: "error", message: groqErrorMessage(t, toGroqError(error)) });
    }
  };

  const assistant = ASSISTANTS[selected];

  return (
    <div className="space-y-8 p-5">
      <div role="group" aria-label={t("settings.assistants.select")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ASSISTANT_LIST.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === selected}
            onClick={() => setSelected(item.id)}
            className={`flex items-center gap-2.5 rounded-card border p-2.5 text-start transition-colors ${
              item.id === selected ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-3"
            }`}
          >
            <AssistantAvatar id={item.id} size="md" />
            <span className="min-w-0">
              <span className="block text-sm font-bold">{item.name}</span>
              <span className="block truncate text-xs text-fg-muted">{t(`assistant.${item.id}.role` as MessageKey)}</span>
            </span>
          </button>
        ))}
      </div>

      <section className="space-y-4">
        <p className="text-sm text-fg-muted">
          {assistant.modelLabel} · {t(`assistant.${selected}.description` as MessageKey)}
        </p>
        <ModelField slot={selected} availableIds={availableIds} />
        <p className="text-[13px] text-fg-muted">{t("settings.assistants.modelHelp")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={runCheck} disabled={check.kind === "running"}>
            {check.kind === "running" ? t("settings.assistants.checking") : t("settings.assistants.check")}
          </Button>
          {check.kind === "error" && (
            <span role="alert" className="text-[13px] font-semibold text-danger">
              {check.message}
            </span>
          )}
        </div>
      </section>

      <PromptEditor key={selected} assistantId={selected} />

      <SettingBlock title={t("settings.assistants.visionTitle")} help={t("settings.assistants.visionHelp")}>
        <p className="text-sm text-fg-muted">{VISION_MODEL.label}</p>
        <ModelField slot="vision" availableIds={availableIds} />
      </SettingBlock>
    </div>
  );
}
