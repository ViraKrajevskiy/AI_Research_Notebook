export type Source = {
  id: number; title: string; kind: string; status: "queued" | "ready" | "processing" | "failed";
  mediaKey?: string; progress?: number; reason?: string; reasonKey?: "password" | "readFail"; active: boolean;
  paras?: { pg: number; t: string }[]; lines?: { t: number; s: string }[]; dur?: number;
};
export type Loc = { p?: number; t?: number };
export type Cite = { n: number; id: number; loc: Loc; tip: string; quote?: string };
export type Msg = { role: "q" | "a"; parts: (string | Cite)[]; conflicts?: Cite[]; badges?: { k?: BadgeKey; t?: string; w?: boolean }[]; note?: "noActive" | "noMatch"; voice?: boolean };
export type BadgeKey = "found" | "none" | "insufficient";
export type Prefs = { mode: "system" | "light" | "dark"; accent: "ink" | "teal" | "plum" | "graphite"; size: "s" | "m" | "l"; brief: boolean };
export type User = { name: string; email: string };

export type Notebook = { id: string; title: string };
export type Note = { id: number; text: string; from?: string; fromKey?: "assistant"; cite?: Cite };
export type ArtKind = "guide" | "brief" | "timeline" | "quiz" | "audio" | "glossary";
export type Quiz = { q: string; opts: string[]; ok: number; why: string };
export type Artifact = {
  id: number; kind: ArtKind; title: string; status: "generating" | "ready"; progress: number;
  lines: { sp?: string; t: string }[]; quiz?: Quiz[];
};
export type NbData = { sources: Source[]; msgs: Msg[]; notes: Note[]; arts: Artifact[] };
export type Tab = "src" | "notes" | "studio";
