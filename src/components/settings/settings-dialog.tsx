"use client";

import { Dialog } from "@/components/ui/dialog";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import { AboutSection } from "./about-section";
import { ApiKeySection } from "./api-key-section";
import { AssistantsSection } from "./assistants-section";
import { GeneralSection } from "./general-section";

export const SETTINGS_TABS = ["general", "apiKey", "assistants", "about"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

const SECTIONS = {
  general: GeneralSection,
  apiKey: ApiKeySection,
  assistants: AssistantsSection,
  about: AboutSection,
} satisfies Record<SettingsTab, () => React.JSX.Element>;

interface SettingsDialogProps {
  open: boolean;
  tab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  onClose: () => void;
}

export function SettingsDialog({ open, tab, onTabChange, onClose }: SettingsDialogProps) {
  const t = useT();
  const Section = SECTIONS[tab];

  return (
    <Dialog open={open} onClose={onClose} title={t("settings.title")} size="lg">
      <div role="tablist" aria-label={t("settings.title")} className="flex gap-1 overflow-x-auto border-b border-line px-4 pt-2">
        {SETTINGS_TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="settings-panel"
            onClick={() => onTabChange(id)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
              tab === id ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg"
            }`}
          >
            {t(`settings.tab.${id}` as MessageKey)}
          </button>
        ))}
      </div>
      <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
        <Section />
      </div>
    </Dialog>
  );
}
