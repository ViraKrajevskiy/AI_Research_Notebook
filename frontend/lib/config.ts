import type { ArtKind, Prefs } from "./types";

export const DEFAULT_PREFS: Prefs = { mode: "system", accent: "ink", size: "m", brief: false };

export const MAX_MB = 50;
export const ACCEPT = ".pdf,.docx,.txt,.md,.mp3,.wav,.m4a,.mp4,.webm";
const KIND: Record<string, string> = { pdf: "pdf", docx: "docx", txt: "md", md: "md", mp3: "mp3", wav: "wav", m4a: "m4a", mp4: "mp4", webm: "webm" };
const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

export type FileError = { k: "errFormat" | "errSize"; name: string; ext: string; mb: number };

export function checkFile(file: File): FileError | null {
  const ext = extOf(file.name);
  if (!KIND[ext]) return { k: "errFormat", name: file.name, ext, mb: MAX_MB };
  if (file.size > MAX_MB * 1024 * 1024) return { k: "errSize", name: file.name, ext, mb: MAX_MB };
  return null;
}

export const KINDS: ArtKind[] = ["guide", "glossary", "brief", "timeline", "quiz", "audio"];
