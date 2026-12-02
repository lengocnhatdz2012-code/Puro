"use client";

import { useEffect } from "react";
import { useSettings } from "@/lib/settings/store";
import { applyAppearance } from "@/lib/theme/apply";

/** Keeps <html> attributes (theme, mode, density, language, accent) in sync with settings. */
export function ThemeEffects() {
  const settings = useSettings();

  useEffect(() => {
    applyAppearance(settings);
    if (settings.appearance !== "system") return;

    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyAppearance(settings);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [settings]);

  return null;
}
