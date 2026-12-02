import { useSyncExternalStore } from "react";
import { DEFAULT_ASSISTANT_ID, isAssistantId, type AssistantId } from "@/config/assistants";
import type { ModelSlot } from "@/config/groq";
import { MODEL_SLOTS } from "@/config/groq";
import {
  APPEARANCES,
  DEFAULT_THEME,
  DENSITIES,
  HEX_COLOR_PATTERN,
  THEME_IDS,
  type Appearance,
  type Density,
  type ThemeId,
} from "@/config/themes";
import { DEFAULT_LOCALE, detectBrowserLocale, isLocaleId, type LocaleId } from "@/i18n/languages";

/**
 * User settings, kept in localStorage.
 * NOTE: the Groq API key is stored here too. localStorage is not a secure
 * place for secrets; Puro says so in Settings and never logs or displays it.
 */

import { SETTINGS_STORAGE_KEY } from "./constants";

export interface Settings {
  language: LocaleId;
  appearance: Appearance;
  theme: ThemeId;
  /** Custom accent as #rrggbb, or null for the theme's own accent. */
  accent: string | null;
  density: Density;
  apiKey: string;
  lastAssistantId: AssistantId;
  /** Only assistants whose prompt was edited have an entry. */
  systemPrompts: Partial<Record<AssistantId, string>>;
  /** Only slots whose model ID was edited have an entry. */
  modelIds: Partial<Record<ModelSlot, string>>;
}

export const DEFAULT_SETTINGS: Settings = {
  language: DEFAULT_LOCALE,
  appearance: "system",
  theme: DEFAULT_THEME,
  accent: null,
  density: "comfortable",
  apiKey: "",
  lastAssistantId: DEFAULT_ASSISTANT_ID,
  systemPrompts: {},
  modelIds: {},
};

function pickOption<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function pickStrings<K extends string>(keys: readonly K[], value: unknown): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {};
  if (typeof value !== "object" || value === null) return result;
  for (const key of keys) {
    const entry = (value as Record<string, unknown>)[key];
    if (typeof entry === "string") result[key] = entry;
  }
  return result;
}

function parseSettings(raw: string | null): Settings {
  let stored: Record<string, unknown> | null = null;
  try {
    stored = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    stored = null;
  }
  if (!stored) return { ...DEFAULT_SETTINGS, language: detectBrowserLocale() };

  return {
    language: isLocaleId(stored.language) ? stored.language : detectBrowserLocale(),
    appearance: pickOption(APPEARANCES, stored.appearance, DEFAULT_SETTINGS.appearance),
    theme: pickOption(THEME_IDS, stored.theme, DEFAULT_SETTINGS.theme),
    accent: typeof stored.accent === "string" && HEX_COLOR_PATTERN.test(stored.accent) ? stored.accent : null,
    density: pickOption(DENSITIES, stored.density, DEFAULT_SETTINGS.density),
    apiKey: typeof stored.apiKey === "string" ? stored.apiKey : "",
    lastAssistantId: isAssistantId(stored.lastAssistantId) ? stored.lastAssistantId : DEFAULT_ASSISTANT_ID,
    systemPrompts: pickStrings(["mate", "coder", "sage", "muse"] as const, stored.systemPrompts),
    modelIds: pickStrings(MODEL_SLOTS, stored.modelIds),
  };
}

let cache: Settings | null = null;
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  cache ??= parseSettings(localStorage.getItem(SETTINGS_STORAGE_KEY));
  return cache;
}

function notify() {
  listeners.forEach((listener) => listener());
}

export function updateSettings(patch: Partial<Settings>): void {
  cache = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Storage may be full or blocked; the in-memory settings still apply this session.
  }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SETTINGS_STORAGE_KEY) {
      cache = parseSettings(event.newValue);
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Reactive settings. During SSR/hydration this returns the defaults. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
}

const subscribeNever = () => () => undefined;

/** False on the server and during hydration, true afterwards. */
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

/** Show only the last four characters of a key. */
export function maskKey(key: string): string {
  const trimmed = key.trim();
  return trimmed.length <= 8 ? "••••" : `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}
