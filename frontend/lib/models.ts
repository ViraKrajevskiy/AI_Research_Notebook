"use client";
import { usePersisted } from "./usePersisted";

export type Tier = "fast" | "balanced" | "accurate";

/** Демо-список. Позже заменить ответом бэкенда (GET /models), id оставить как есть. */
export const MODELS: { id: string; name: string; tier: Tier }[] = [
  { id: "claude-haiku", name: "Claude Haiku", tier: "fast" },
  { id: "claude-sonnet", name: "Claude Sonnet", tier: "balanced" },
  { id: "claude-opus", name: "Claude Opus", tier: "accurate" },
];
export const DEFAULT_MODEL = "claude-sonnet";

/** Выбранная модель хранится в localStorage (arn.model). Читать можно в любом компоненте. */
export function useModel(): [string, (id: string) => void] {
  const [id, setId] = usePersisted<string>("arn.model", DEFAULT_MODEL);
  return [MODELS.some((m) => m.id === id) ? id : DEFAULT_MODEL, setId];
}
