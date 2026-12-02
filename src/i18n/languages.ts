/**
 * Supported interface languages. To add one: add it here, create
 * `locales/<id>.ts` typed as `Messages`, and register it in `translate.ts`.
 * `dir: "rtl"` is supported by the layout (logical CSS properties) and applied
 * to <html>, so right-to-left languages can be enabled without further changes.
 */
export const LANGUAGES = [
  { id: "en", nativeName: "English", dir: "ltr" },
  { id: "vi", nativeName: "Tiếng Việt", dir: "ltr" },
  { id: "th", nativeName: "ไทย", dir: "ltr" },
  { id: "ru", nativeName: "Русский", dir: "ltr" },
  { id: "es", nativeName: "Español", dir: "ltr" },
  { id: "fr", nativeName: "Français", dir: "ltr" },
  { id: "de", nativeName: "Deutsch", dir: "ltr" },
  { id: "ja", nativeName: "日本語", dir: "ltr" },
  { id: "ko", nativeName: "한국어", dir: "ltr" },
  { id: "zh-CN", nativeName: "简体中文", dir: "ltr" },
] as const;

export type LocaleId = (typeof LANGUAGES)[number]["id"];
export type TextDirection = "ltr" | "rtl";

export const DEFAULT_LOCALE: LocaleId = "en";

export function isLocaleId(value: unknown): value is LocaleId {
  return LANGUAGES.some((language) => language.id === value);
}

export function getDirection(locale: LocaleId): TextDirection {
  return LANGUAGES.find((language) => language.id === locale)?.dir ?? "ltr";
}

/** Pick the first supported language from the browser's preferences, else English. */
export function detectBrowserLocale(preferred: readonly string[] = navigator.languages): LocaleId {
  for (const tag of preferred) {
    const lower = tag.toLowerCase();
    if (lower === "zh" || lower.startsWith("zh-cn") || lower.startsWith("zh-hans") || lower.startsWith("zh-sg")) {
      return "zh-CN";
    }
    const base = lower.split("-")[0];
    const match = LANGUAGES.find((language) => language.id.toLowerCase() === base);
    if (match) return match.id;
  }
  return DEFAULT_LOCALE;
}
