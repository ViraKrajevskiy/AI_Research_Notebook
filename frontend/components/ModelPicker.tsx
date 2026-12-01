"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { MODELS, useModel } from "@/lib/models";
import { getAIProviders } from "@/lib/api";
import SelectMenu from "./SelectMenu";

/** Выбор модели ИИ. Значение хранится в localStorage (arn.model), читать можно через useModel().
 *  card: блок на экране входа; plain: поле для настроек; compact: маленький список в шапке чата. */
export default function ModelPicker({ variant = "card" }: { variant?: "card" | "plain" | "compact" }) {
  const { t } = useI18n();
  const [model, setModel] = useModel();
  const [configured, setConfigured] = useState<Record<string, boolean>>({ mock: true });
  useEffect(() => {
    let active = true;
    getAIProviders().then((items) => {
      if (active) setConfigured(Object.fromEntries(items.map((item) => [item.id, item.configured])));
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const current = MODELS.find((m) => m.id === model);
  const name = (m: typeof MODELS[number]) => `${m.name} · ${t.model.tiers[m.tier]}${m.id !== "mock" && configured[m.id] === false ? " · нет ключа" : ""}`;

  if (variant === "compact") return (
    <SelectMenu value={model} onChange={setModel} ariaLabel={t.model.label} className="hidden w-[10.5rem] max-w-[10.5rem] shrink-0 lg:block"
      options={MODELS.map((m) => ({ value: m.id, label: name(m) }))} />
  );

  const select = <SelectMenu value={model} onChange={setModel} ariaLabel={t.model.label} className="w-full"
    options={MODELS.map((m) => ({ value: m.id, label: name(m) }))} />;

  if (variant === "plain") return (
    <div className="flex flex-col gap-1.5">
      {select}
      {current && <p className="text-xs text-muted">{configured[current.id] === false ? `Добавь ${current.id.toUpperCase()}_API_KEY в локальную конфигурацию.` : t.model.note}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3.5">
      <label className="field" htmlFor="ai-model-card">{t.model.label}{select}</label>
      <p className="text-xs text-muted">{t.model.note}</p>
    </div>
  );
}
