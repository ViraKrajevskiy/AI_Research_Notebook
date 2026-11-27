import type { Prefs } from "./types";

const ACCENTS = ["ink", "teal", "plum", "graphite"];

export function applyPrefs(p: Prefs) {
  const r = document.documentElement;
  const dark = p.mode === "system" ? matchMedia("(prefers-color-scheme:dark)").matches : p.mode === "dark";
  r.dataset.theme = dark ? "dark" : "light";
  r.dataset.accent = ACCENTS.includes(p.accent) ? p.accent : "ink";
  r.style.setProperty("--read", { s: "15px", m: "16px", l: "18px" }[p.size]);
}
