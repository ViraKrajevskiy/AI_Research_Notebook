export type Source = {
  id: number; title: string; kind: string; status: "queued" | "ready" | "processing" | "failed" | "cancelled";
  mediaKey?: string; progress?: number; reason?: string; reasonKey?: "password" | "readFail"; active: boolean;
  paras?: { pg: number; t: string }[]; lines?: { t: number; s: string }[]; dur?: number; favorite?: boolean;
};
export type Loc = { p?: number; t?: number };
export type Cite = { n: number; id: number; loc: Loc; tip: string; quote?: string };
export type Msg = { role: "q" | "a"; parts: (string | Cite)[]; conflicts?: Cite[]; badges?: { k?: BadgeKey; t?: string; w?: boolean }[]; note?: "noActive" | "noMatch"; voice?: boolean; tokensUsed?: number; tokensEstimated?: boolean };
export type BadgeKey = "found" | "none" | "insufficient";
export type Prefs = { mode: "system" | "light" | "dark"; accent: "ink" | "teal" | "plum" | "graphite"; size: "s" | "m" | "l"; brief: boolean };
export type User = { id: string; name: string; email: string };

export type Notebook = { id: number; title: string };
export type Note = { id: string; text: string; from?: string; fromKey?: "assistant"; cite?: Cite };
export type ArtKind = "guide" | "brief" | "timeline" | "quiz" | "audio" | "glossary";
export type Quiz = { q: string; opts: string[]; ok: number; why: string };
export type Artifact = {
  id: string; kind: ArtKind; title: string; status: "generating" | "ready" | "failed"; progress: number;
  lines: { sp?: string; t: string; start_s?: number; end_s?: number }[]; quiz?: Quiz[]; error?: string; audioUrl?: string;
  tokensUsed?: number; tokensEstimated?: boolean;
};
export type NbData = { sources: Source[]; msgs: Msg[]; notes: Note[]; arts: Artifact[] };
export type Tab = "src" | "notes" | "studio";
