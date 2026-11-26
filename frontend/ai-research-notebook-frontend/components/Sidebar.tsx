"use client";
import type { Source, User } from "@/lib/types";
import { Logo } from "./AuthScreen";

const chip: Record<string, string> = {
  pdf: "bg-[#4A2530] text-[#FFB4BF]", mp3: "bg-[#2F2A52] text-[#C9C0FF]",
  md: "bg-[#1B3550] text-[#A9D4FF]", docx: "bg-[#1F3F4A] text-[#9FE3F2]",
};
type Props = { sources: Source[]; user: User; onToggle: (id: number) => void; onOpen: (id: number) => void; onRetry: (id: number) => void; onSettings: () => void };

export default function Sidebar({ sources, user, onToggle, onOpen, onRetry, onSettings }: Props) {
  const n = sources.filter((s) => s.active && s.status === "ready").length;
  const ini = user.name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <aside className="flex min-h-0 flex-col bg-side text-[#E8EEF7]">
      <div className="flex items-center gap-2.5 px-4 pb-1.5 pt-[18px] font-semibold"><Logo /> Research Notebook</div>
      <div className="border-b border-white/10 px-4 pb-3 pt-2">
        <h2 className="font-semibold">Источники</h2>
        <p className="text-xs text-[#8FA1BA]">Активно {n} из {sources.length}</p>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
        {sources.map((s) => (
          <div key={s.id} className={`rounded-xl border border-white/10 bg-white/[.06] p-2.5 ${s.active ? "" : "opacity-60"}`}>
            <div className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 accent-[var(--g1)]" checked={s.active} disabled={s.status !== "ready"}
                onChange={() => onToggle(s.id)} aria-label={`Использовать «${s.title}» в ответах`} />
              <span className="min-w-0 flex-1 break-words font-medium">{s.title}</span>
              <span className={`rounded-full px-2 py-px text-[11px] ${chip[s.kind] ?? "bg-white/10"}`}>{s.kind}</span>
            </div>
            {s.status === "ready" && (
              <p className="mt-1.5 text-xs text-[#8FA1BA]">Готов к вопросам <button className="text-g1 underline" onClick={() => onOpen(s.id)}>Открыть</button></p>
            )}
            {s.status === "processing" && (<>
              <p className="mt-1.5 text-xs text-[#8FA1BA]">Обработка {s.progress}%</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-white/10"><i className="block h-full bg-g1 transition-all" style={{ width: `${s.progress}%` }} /></div>
            </>)}
            {s.status === "failed" && (
              <p className="mt-1.5 text-xs text-[#FFA680]">{s.reason} <button className="text-g1 underline" onClick={() => onRetry(s.id)}>Повторить</button></p>
            )}
          </div>
        ))}
      </div>
      <button onClick={onSettings} aria-label="Настройки профиля" className="flex items-center gap-2.5 border-t border-white/10 px-4 py-3 text-left hover:bg-white/5">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-gradient-to-br from-g1 to-g2 text-xs font-bold text-on-g">{ini}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
        <span className="text-xs text-[#8FA1BA]">Настройки</span>
      </button>
    </aside>
  );
}
