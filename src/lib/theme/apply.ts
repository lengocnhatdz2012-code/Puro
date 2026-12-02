import { getDirection } from "@/i18n/languages";
import type { Settings } from "@/lib/settings/store";

export function resolveMode(appearance: Settings["appearance"]): "light" | "dark" {
  if (appearance === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return appearance;
}

/**
 * Reflect appearance settings on <html>. Colours come from CSS variables in
 * `globals.css`, so switching is instant and needs no re-render.
 */
export function applyAppearance(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.mode = resolveMode(settings.appearance);
  root.dataset.density = settings.density;
  root.lang = settings.language;
  root.dir = getDirection(settings.language);

  if (settings.accent) root.style.setProperty("--accent", settings.accent);
  else root.style.removeProperty("--accent");
}
