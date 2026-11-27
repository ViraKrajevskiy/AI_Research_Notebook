"use client";
import { LANGS, useI18n } from "@/lib/i18n";

/** Тумблер языка RU / EN / UZ. full=true показывает полные названия (для настроек). */
export default function LangToggle({ full = false, className = "" }: { full?: boolean; className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t.common.language} className={`seg ${full ? "" : "w-auto"} ${className}`}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" lang={l.id} aria-pressed={lang === l.id} onClick={() => setLang(l.id)}
          title={l.name} className={full ? "" : "!px-2.5 !py-1 !text-xs"}>
          {full ? l.name : l.short}
        </button>
      ))}
    </div>
  );
}
