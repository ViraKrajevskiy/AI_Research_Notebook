"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Prefs, User } from "@/lib/types";
import LangToggle from "./LangToggle";
import ModelPicker from "./ModelPicker";
import { Icon } from "./ui";
import ResetPassword from "./ResetPassword";

const ACC: { id: Prefs["accent"]; c: string }[] = [
  { id: "ink", c: "#3347C9" }, { id: "teal", c: "#0B6E64" },
  { id: "plum", c: "#8A2E7B" }, { id: "graphite", c: "#2B3340" },
];

function Seg<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {items.map(([v, n]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{n}</button>
      ))}
    </div>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 text-[13px] font-semibold text-muted">{children}</h3>;

type Props = { open: boolean; onClose: () => void; user: User; prefs: Prefs; onPrefs: (p: Prefs) => void; onName: (n: string) => Promise<void>; onLogout: () => void };

export default function Settings({ open, onClose, user, prefs, onPrefs, onName, onLogout }: Props) {
  const { t } = useI18n();
  const s = t.settings;
  const ref = useRef<HTMLDialogElement>(null);
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const set = (p: Partial<Prefs>) => onPrefs({ ...prefs, ...p });

  return (
    <dialog ref={ref} onClose={() => { setPasswordResetOpen(false); onClose(); }} className="modal">
      <div className="grid h-full place-items-center overflow-hidden p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="document" className="flex max-h-full w-[min(480px,100%)] flex-col overflow-hidden rounded-2xl border border-line bg-panel text-ink shadow-[var(--elev)]">
      <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
        <h2 className="font-display text-xl font-semibold">{s.title}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={t.common.close} title={t.common.close}><Icon n="close" /></button>
      </div>
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-4">
        <section><H>{s.profile}</H>
          <label className="field">{s.name}<input key={user.name} className="input" defaultValue={user.name} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== user.name) void onName(name); }} /></label>
          <p className="mt-1.5 text-xs text-muted">{user.email}</p></section>
        <section>
          <H>{s.password}</H>
          <p className="mb-2 text-xs text-muted">{s.passwordHelp}</p>
          <button className="btn btn-sm" onClick={() => setPasswordResetOpen(true)}>{s.resetPassword}</button>
        </section>
        <section><H>{s.language}</H><LangToggle full /></section>
        <section><H>{t.model.label}</H><ModelPicker variant="plain" /></section>
        <section><H>{s.theme}</H><Seg value={prefs.mode} onChange={(mode) => set({ mode })} items={[["system", s.themeSystem], ["light", s.themeLight], ["dark", s.themeDark]]} /></section>
        <section><H>{s.color}</H>
          <div className="flex flex-wrap gap-2">
            {ACC.map((a) => (
              <button key={a.id} aria-pressed={prefs.accent === a.id} onClick={() => set({ accent: a.id })}
                className={`chip gap-2 pl-2 ${prefs.accent === a.id ? "!border-accent !bg-soft !text-ink" : ""}`}>
                <i className="h-4 w-4 rounded-full" style={{ background: a.c }} />{s.accents[a.id]}
              </button>
            ))}
          </div></section>
        <section><H>{s.textSize}</H><Seg value={prefs.size} onChange={(size) => set({ size })} items={[["s", s.sizeS], ["m", s.sizeM], ["l", s.sizeL]]} /></section>
        <section><H>{s.answers}</H>
          <label className="flex items-center gap-2.5"><input type="checkbox" className="check" checked={prefs.brief} onChange={(e) => set({ brief: e.target.checked })} />{s.brief}</label>
          <p className="mt-1.5 text-xs text-muted">{s.briefNote}</p></section>
        <button className="btn btn-danger self-start" onClick={onLogout}>{s.logout}</button>
      </div>
      </div>
      {passwordResetOpen && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setPasswordResetOpen(false); } }} onMouseDown={(event) => { if (event.target === event.currentTarget) setPasswordResetOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="password-reset-title" className="flex max-h-[min(90dvh,680px)] w-full max-w-[420px] flex-col gap-3.5 overflow-y-auto rounded-2xl border border-line bg-panel p-5 text-ink shadow-[var(--elev)]">
            <div className="flex items-center justify-between gap-3">
              <h2 id="password-reset-title" className="font-display text-xl font-semibold">{t.reset.title}</h2>
              <button className="icon-btn" onClick={() => setPasswordResetOpen(false)} aria-label={t.common.close} title={t.common.close}><Icon n="close" /></button>
            </div>
            <ResetPassword email={user.email} inSettings onBack={() => setPasswordResetOpen(false)} />
          </div>
        </div>
      )}
      </div>
    </dialog>
  );
}
