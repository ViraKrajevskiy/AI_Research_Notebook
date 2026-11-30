"use client";
import { useEffect } from "react";
import { usePersisted } from "./usePersisted";

export type Tier = "fast" | "balanced" | "accurate";

/** Выбор AI-провайдера; ключи остаются на backend и никогда не попадают в браузер. */
export const MODELS: { id: string; name: string; tier: Tier }[] = [
  { id: "gemini", name: "Gemini", tier: "balanced" },
  { id: "groq", name: "Groq", tier: "fast" },
  { id: "openai", name: "OpenAI", tier: "accurate" },
  { id: "zehn", name: "Zehn", tier: "balanced" },
  { id: "mock", name: "Тестовый режим", tier: "fast" },
];
// Keep a fresh local install usable without real provider credentials.
export const DEFAULT_MODEL = "mock";

/** Выбранная модель хранится в localStorage (arn.model). Читать можно в любом компоненте. */
export function useModel(): [string, (id: string) => void] {
  const [id, setId, ready] = usePersisted<string>("arn.model", DEFAULT_MODEL);
  const valid = MODELS.some((m) => m.id === id);
  useEffect(() => { if (ready && !valid) setId(DEFAULT_MODEL); }, [ready, valid, id, setId]);
  return [valid ? id : DEFAULT_MODEL, setId];
}
