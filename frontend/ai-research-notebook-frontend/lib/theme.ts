import type { Prefs } from "./types";

export function applyPrefs(p: Prefs) {
  const r = document.documentElement;
  const dark = p.mode === "system" ? matchMedia("(prefers-color-scheme:dark)").matches : p.mode === "dark";
  r.dataset.theme = dark ? "dark" : "light";
  r.dataset.accent = p.accent;
  r.style.setProperty("--read", { s: "15px", m: "16px", l: "18px" }[p.size]);
}
