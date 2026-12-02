"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { groqErrorMessage } from "@/i18n/describe";
import { useT } from "@/i18n/provider";
import { listModels } from "@/lib/groq/client";
import { toGroqError } from "@/lib/groq/errors";
import { maskKey, updateSettings, useSettings } from "@/lib/settings/store";
import { FIELD_CLASS, SettingBlock } from "./controls";

type TestState = { kind: "idle" } | { kind: "running" } | { kind: "ok" | "error"; message: string };

export function ApiKeySection() {
  const t = useT();
  const { apiKey } = useSettings();
  const [value, setValue] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [test, setTest] = useState<TestState>({ kind: "idle" });

  const save = (event: FormEvent) => {
    event.preventDefault();
    const key = value.trim();
    if (!key) return;
    updateSettings({ apiKey: key });
    setValue("");
    setJustSaved(true);
    setTest({ kind: "idle" });
  };

  const remove = () => {
    updateSettings({ apiKey: "" });
    setJustSaved(false);
    setTest({ kind: "idle" });
  };

  const runTest = async () => {
    setTest({ kind: "running" });
    try {
      const models = await listModels(apiKey);
      setTest({ kind: "ok", message: t("settings.api.testOk", { count: models.length }) });
    } catch (error) {
      setTest({ kind: "error", message: groqErrorMessage(t, toGroqError(error)) });
    }
  };

  return (
    <div className="space-y-6 p-5">
      <SettingBlock title={t("settings.api.title")} help={t("settings.api.help")}>
        <p className="flex gap-2.5 rounded-card border border-line bg-surface-2 p-3 text-[13px]">
          <Icon name="alert" className="mt-0.5 size-4 text-fg-muted" />
          <span>{t("settings.api.warning")}</span>
        </p>

        <p className="text-sm" aria-live="polite">
          {apiKey ? t("settings.api.current", { mask: maskKey(apiKey) }) : t("settings.api.none")}
          {justSaved && <span className="ms-2 font-semibold text-success">{t("settings.api.saved")}</span>}
        </p>

        <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            name="groq-api-key"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t("settings.api.placeholder")}
            aria-label={t("settings.api.label")}
            autoComplete="new-password"
            spellCheck={false}
            className={`${FIELD_CLASS} font-mono`}
          />
          <Button type="submit" variant="primary" disabled={!value.trim()}>
            {t("settings.api.save")}
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={runTest} disabled={!apiKey || test.kind === "running"}>
            {test.kind === "running" ? t("settings.api.testing") : t("settings.api.test")}
          </Button>
          <Button variant="ghost" icon="trash" onClick={remove} disabled={!apiKey}>
            {t("settings.api.remove")}
          </Button>
        </div>

        {(test.kind === "ok" || test.kind === "error") && (
          <p role={test.kind === "error" ? "alert" : "status"} className={`text-sm font-semibold ${test.kind === "ok" ? "text-success" : "text-danger"}`}>
            {test.message}
          </p>
        )}
      </SettingBlock>
    </div>
  );
}
