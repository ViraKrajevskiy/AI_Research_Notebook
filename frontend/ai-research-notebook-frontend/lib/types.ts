export type Source = {
  id: number; title: string; kind: string; status: "ready" | "processing" | "failed";
  progress?: number; reason?: string; active: boolean;
  paras?: { pg: number; t: string }[]; lines?: { t: number; s: string }[]; dur?: number;
};
export type Loc = { p?: number; t?: number };
export type Cite = { n: number; id: number; loc: Loc; tip: string };
export type Msg = { role: "q" | "a"; parts: (string | Cite)[]; badges?: { t: string; w?: boolean }[] };
export type Prefs = { mode: "system" | "light" | "dark"; accent: "emerald" | "indigo" | "amber" | "rose"; size: "s" | "m" | "l"; brief: boolean };
export type User = { name: string; email: string };
