"use client";
import { useI18n } from "@/lib/i18n";
import { MODELS, useModel } from "@/lib/models";

/** Выбор модели ИИ. Значение хранится в localStorage (arn.model), читать можно через useModel().
 *  card: блок на экране входа; plain: поле для настроек; compact: маленький список в шапке чата. */
export default function ModelPicker({ variant = "card" }: { variant?: "card" | "plain" | "compact" }) {
  const { t } = useI18n();
  const [model, setModel] = useModel();
  const current = MODELS.find((m) => m.id === model);

  if (variant === "compact") return (
    <select value={model} onChange={(e) => setModel(e.target.value)} aria-label={t.model.label} title={t.model.label}
      className="select hidden max-w-[150px] !py-1 !pl-2.5 !pr-8 text-xs md:block">
      {MODELS.map((m) => <option key={m.id} value={m.id} className="bg-panel text-ink">{m.name}</option>)}
    </select>
  );

  const select = (
    <select id={`ai-model-${variant}`} className="select w-full" value={model} onChange={(e) => setModel(e.target.value)}>
      {MODELS.map((m) => <option key={m.id} value={m.id} className="bg-panel text-ink">{m.name} · {t.model.tiers[m.tier]}</option>)}
    </select>
  );

  if (variant === "plain") return (
    <div className="flex flex-col gap-1.5">
      {select}
      {current && <p className="text-xs text-muted">{t.model.note}</p>}
    </div>
  );

  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3.5">
      <label className="field" htmlFor="ai-model-card">{t.model.label}{select}</label>
      <p className="text-xs text-muted">{t.model.note}</p>
    </div>
  );
}
