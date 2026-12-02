/**
 * Theme identifiers. The actual palettes live in `src/app/globals.css` as CSS
 * variables scoped by `[data-theme][data-mode]`, so adding a theme means
 * adding an id here, a palette block there, and a label in the locale files.
 */
export const THEME_IDS = [
  "vanilla",
  "sage",
  "lavender",
  "midnight",
  "mocha",
  "sakura",
  "mono",
  "cloud",
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const APPEARANCES = ["light", "dark", "system"] as const;
export type Appearance = (typeof APPEARANCES)[number];

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export const DEFAULT_THEME: ThemeId = "vanilla";

/** Muted accent presets offered next to the free colour picker. */
export const ACCENT_PRESETS = [
  "#a8573b",
  "#4f7a5e",
  "#7a5ea8",
  "#3e63a8",
  "#b5546e",
  "#8a5a3c",
  "#3f7ea6",
  "#5f5f5c",
] as const;

export const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
