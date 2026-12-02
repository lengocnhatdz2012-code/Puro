"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useSettings } from "@/lib/settings/store";
import type { LocaleId } from "./languages";
import { translate, type Translate } from "./translate";

interface I18nValue {
  locale: LocaleId;
  t: Translate;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const { language } = useSettings();
  const t = useCallback<Translate>((key, params) => translate(language, key, params), [language]);
  const value = useMemo(() => ({ locale: language, t }), [language, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}

export function useT(): Translate {
  return useI18n().t;
}
