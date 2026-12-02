import { SETTINGS_STORAGE_KEY } from "@/lib/settings/constants";

/**
 * Runs before first paint (inline in <head>) so the saved theme is applied
 * without a flash. It mirrors `applyAppearance` in `apply.ts` for the
 * attributes that affect colour; language is applied by React afterwards.
 */
export const THEME_BOOTSTRAP_SCRIPT = `(function(){try{
var s=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_STORAGE_KEY)})||"{}");
var d=document.documentElement;
var a=s.appearance||"system";
var dark=a==="dark"||(a==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
d.dataset.theme=s.theme||"vanilla";
d.dataset.mode=dark?"dark":"light";
d.dataset.density=s.density||"comfortable";
if(/^#[0-9a-f]{6}$/i.test(s.accent||""))d.style.setProperty("--accent",s.accent);
}catch(e){}})();`;
