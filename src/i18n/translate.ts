import { en, type MessageKey, type Messages } from "./locales/en";
import { de } from "./locales/de";
import { es } from "./locales/es";
import { fr } from "./locales/fr";
import { ja } from "./locales/ja";
import { ko } from "./locales/ko";
import { ru } from "./locales/ru";
import { th } from "./locales/th";
import { vi } from "./locales/vi";
import { zhCN } from "./locales/zh-CN";
import type { LocaleId } from "./languages";

export type { MessageKey };
export type TranslationParams = Record<string, string | number | undefined>;
export type Translate = (key: MessageKey, params?: TranslationParams) => string;

const CATALOGS: Record<LocaleId, Partial<Messages>> = {
  en,
  vi,
  th,
  ru,
  es,
  fr,
  de,
  ja,
  ko,
  "zh-CN": zhCN,
};

/** Look up a message, falling back to English, then to the key itself. */
export function translate(locale: LocaleId, key: MessageKey, params?: TranslationParams): string {
  const template = CATALOGS[locale][key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params[name];
    return value === undefined ? placeholder : String(value);
  });
}
