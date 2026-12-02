"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { ACCENT_PRESETS, APPEARANCES, DENSITIES, THEME_IDS, type ThemeId } from "@/config/themes";
import { useI18n } from "@/i18n/provider";
import { isLocaleId, LANGUAGES } from "@/i18n/languages";
import type { MessageKey } from "@/i18n/translate";
import { updateSettings, useSettings } from "@/lib/settings/store";
import { resolveMode } from "@/lib/theme/apply";
import { FIELD_CLASS, Segmented, SettingBlock } from "./controls";

/** A miniature chat drawn with one theme's palette, scoped through data attributes. */
function ThemeCard({ id, selected, label, mode }: { id: ThemeId; selected: boolean; label: string; mode: "light" | "dark" }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => updateSettings({ theme: id })}
      className={`group rounded-card border p-1.5 text-start transition-colors ${
        selected ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-3"
      }`}
    >
      <span data-theme={id} data-mode={mode} className="flex h-20 overflow-hidden rounded-[0.6rem] border border-line bg-bg">
        <span className="w-1/4 bg-surface-2" />
        <span className="flex flex-1 flex-col justify-between p-2">
          <span className="ms-auto h-3 w-2/3 rounded-full bg-accent-soft" />
          <span className="space-y-1">
            <span className="block h-1.5 w-full rounded-full bg-fg-subtle/60" />
            <span className="block h-1.5 w-4/5 rounded-full bg-fg-subtle/60" />
          </span>
          <span className="flex items-center justify-between rounded-md border border-line bg-surface px-1.5 py-1">
            <span className="h-1.5 w-1/2 rounded-full bg-line" />
            <span className="size-2.5 rounded-sm bg-accent" />
          </span>
        </span>
      </span>
      <span className="mt-1.5 flex items-center justify-between px-1 text-[13px] font-semibold">
        {label}
        {selected && <Icon name="check" className="size-4 text-accent-text" />}
      </span>
    </button>
  );
}

function LivePreview() {
  const { t } = useI18n();
  return (
    <div className="space-y-3 rounded-card border border-line bg-bg p-4">
      <p className="ms-auto w-fit max-w-[85%] rounded-[1.1rem_1.1rem_0.35rem_1.1rem] bg-accent-soft px-3.5 py-2 text-sm">
        {t("empty.title")}
      </p>
      <p className="prose-puro max-w-[95%] !text-[0.95rem]">{t("settings.preview.reply")}</p>
    </div>
  );
}

export function GeneralSection() {
  const { t } = useI18n();
  const settings = useSettings();
  const mode = resolveMode(settings.appearance);
  const isPreset = (settings.accent ?? "") !== "" && ACCENT_PRESETS.some((color) => color === settings.accent);

  return (
    <div className="space-y-8 p-5">
      <SettingBlock title={t("settings.language.title")} help={t("settings.language.help")}>
        <select
          aria-label={t("settings.language.title")}
          value={settings.language}
          onChange={(event) => isLocaleId(event.target.value) && updateSettings({ language: event.target.value })}
          className={`${FIELD_CLASS} max-w-xs`}
        >
          {LANGUAGES.map((language) => (
            <option key={language.id} value={language.id} lang={language.id}>
              {language.nativeName}
            </option>
          ))}
        </select>
      </SettingBlock>

      <SettingBlock title={t("settings.appearance.title")}>
        <Segmented
          label={t("settings.appearance.title")}
          value={settings.appearance}
          onChange={(appearance) => updateSettings({ appearance })}
          options={APPEARANCES.map((value) => ({ value, label: t(`settings.appearance.${value}` as MessageKey) }))}
        />
      </SettingBlock>

      <SettingBlock title={t("settings.theme.title")}>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {THEME_IDS.map((id) => (
            <ThemeCard key={id} id={id} mode={mode} selected={settings.theme === id} label={t(`theme.${id}` as MessageKey)} />
          ))}
        </div>
      </SettingBlock>

      <SettingBlock title={t("settings.accent.title")}>
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_PRESETS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={settings.accent === color}
              onClick={() => updateSettings({ accent: color })}
              style={{ background: color }}
              className={`size-8 rounded-full border-2 transition-transform hover:scale-105 ${
                settings.accent === color ? "border-fg" : "border-surface ring-1 ring-line"
              }`}
            />
          ))}
          <label
            title={t("settings.accent.custom")}
            className={`relative grid size-8 cursor-pointer place-items-center overflow-hidden rounded-full border-2 transition-transform hover:scale-105 ${
              settings.accent && !isPreset ? "border-fg" : "border-surface ring-1 ring-line"
            }`}
            style={{
              background:
                settings.accent && !isPreset
                  ? settings.accent
                  : "conic-gradient(from 0deg, #c97b63, #c9a763, #7fa66b, #63a3c9, #8a6fc9, #c96f9a, #c97b63)",
            }}
          >
            <span className="sr-only">{t("settings.accent.custom")}</span>
            <input
              type="color"
              value={settings.accent ?? "#a8573b"}
              onChange={(event) => updateSettings({ accent: event.target.value })}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
          <Button size="sm" variant="ghost" disabled={settings.accent === null} onClick={() => updateSettings({ accent: null })}>
            {t("settings.accent.reset")}
          </Button>
        </div>
      </SettingBlock>

      <SettingBlock title={t("settings.density.title")}>
        <Segmented
          label={t("settings.density.title")}
          value={settings.density}
          onChange={(density) => updateSettings({ density })}
          options={DENSITIES.map((value) => ({ value, label: t(`settings.density.${value}` as MessageKey) }))}
        />
        <LivePreview />
      </SettingBlock>
    </div>
  );
}
