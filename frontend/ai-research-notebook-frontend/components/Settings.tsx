"use client";
import { useEffect, useRef } from "react";
import type { Prefs, User } from "@/lib/types";

const ACC: { id: Prefs["accent"]; n: string; c: string }[] = [
  { id: "emerald", n: "Изумруд", c: "#0F7B66" }, { id: "indigo", n: "Индиго", c: "#4F46E5" },
  { id: "amber", n: "Янтарь", c: "#C2610C" }, { id: "rose", n: "Роза", c: "#BE385B" },
];

function Seg<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 rounded-xl bg-bg p-1">
      {items.map(([v, n]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}
          className={`flex-1 rounded-[9px] py-1.5 ${value === v ? "bg-panel font-semibold shadow" : "text-muted"}`}>{n}</button>
      ))}
    </div>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 text-[13px] font-semibold text-muted">{children}</h3>;

type Props = { open: boolean; onClose: () => void; user: User; prefs: Prefs; onPrefs: (p: Prefs) => void; onName: (n: string) => void; onLogout: () => void };

export default function Settings({ open, onClose, user, prefs, onPrefs, onName, onLogout }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const set = (p: Partial<Prefs>) => onPrefs({ ...prefs, ...p });

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="w-[min(460px,calc(100%-24px))] rounded-[20px] bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-line px-[22px] py-[18px]">
        <h2 className="font-display text-xl font-semibold">Настройки</h2>
        <button className="btn" onClick={onClose}>Закрыть</button>
      </div>
      <div className="flex flex-col gap-5 px-[22px] pb-[22px] pt-[18px]">
        <section><H>Профиль</H>
          <label className="field">Имя<input key={user.name} className="input" defaultValue={user.name} onBlur={(e) => e.target.value.trim() && onName(e.target.value.trim())} /></label>
          <p className="mt-1.5 text-xs text-muted">{user.email}</p></section>
        <section><H>Тема</H><Seg value={prefs.mode} onChange={(mode) => set({ mode })} items={[["system", "Системная"], ["light", "Светлая"], ["dark", "Тёмная"]]} /></section>
        <section><H>Цвет</H>
          <div className="flex flex-wrap gap-2">
            {ACC.map((a) => (
              <button key={a.id} aria-pressed={prefs.accent === a.id} onClick={() => set({ accent: a.id })}
                className={`flex items-center gap-2 rounded-full border py-1.5 pl-2 pr-3 ${prefs.accent === a.id ? "border-accent bg-soft" : "border-line"}`}>
                <i className="h-4 w-4 rounded-full" style={{ background: a.c }} />{a.n}
              </button>
            ))}
          </div></section>
        <section><H>Размер текста в ответах и источниках</H><Seg value={prefs.size} onChange={(size) => set({ size })} items={[["s", "Мелкий"], ["m", "Средний"], ["l", "Крупный"]]} /></section>
        <section><H>Ответы</H>
          <label className="flex items-center gap-2.5"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={prefs.brief} onChange={(e) => set({ brief: e.target.checked })} />Короткие ответы в голосовом режиме</label>
          <p className="mt-1.5 text-xs text-muted">Ответы всегда строятся только по активным источникам.</p></section>
        <button className="btn self-start" onClick={onLogout}>Выйти из аккаунта</button>
      </div>
    </dialog>
  );
}
