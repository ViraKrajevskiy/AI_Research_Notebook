"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Cite, Msg, Prefs } from "@/lib/types";
import LangToggle from "./LangToggle";
import ModelPicker from "./ModelPicker";
import Voice from "./Voice";
import { Icon } from "./ui";

const SUGG = ["Чем Raft отличается от Paxos?", "Как выбирается лидер?", "Как работает блокчейн?"];
const THEME_KEY = { system: "themeAuto", light: "themeLight", dark: "themeDark" } as const;
const THEME_ICON = { system: "auto", light: "sun", dark: "moon" } as const;

type Props = {
  title: string; msgs: Msg[]; scope: number; onAsk: (q: string) => void; onCite: (c: Cite) => void; onSave: (m: Msg) => void;
  onVoiceTurn: (q: string) => Msg; voice: boolean; setVoice: (v: boolean) => void;
  left: boolean; right: boolean; onLeft: () => void; onRight: () => void; mode: Prefs["mode"]; onTheme: () => void;
};


export default function Chat({ title, msgs, scope, onAsk, onCite, onSave, onVoiceTurn, voice, setVoice, left, right, onLeft, onRight, mode, onTheme }: Props) {
  const { t, f } = useI18n();
  const c = t.chat;
  const themeName = c[THEME_KEY[mode]];
  const [q, setQ] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs]);
  const send = (t: string) => { const s = t.trim(); if (s) { onAsk(s); setQ(""); } };

  return (
    <main className="flex min-h-0 min-w-0 flex-col">
      <header className="flex items-center gap-1 border-b border-line px-3 py-2.5 md:px-4">
        <button className="icon-btn hidden md:grid" onClick={onLeft} aria-pressed={left} aria-label={left ? c.hideSources : c.showSources} title={c.sourcesTitle}><Icon n="panelL" /></button>
        <div className="min-w-0 flex-1 px-2">
          <h1 className="truncate font-display text-[19px] font-semibold tracking-tight md:text-[22px]">{title}</h1>
          <p className="truncate text-[13px] text-muted">{f(c.scope, { n: scope })}</p>
        </div>
        <ModelPicker variant="compact" />
        <LangToggle className="mx-1" />
        <button className="icon-btn" onClick={onTheme} title={f(c.themeTitle, { mode: themeName })} aria-label={f(c.themeAria, { mode: themeName })}><Icon n={THEME_ICON[mode]} /></button>
        <button className="icon-btn hidden md:grid" onClick={onRight} aria-pressed={right} aria-label={right ? c.hideMaterials : c.showMaterials} title={c.materialsTitle}><Icon n="panelR" /></button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-4 py-4 md:px-6" aria-live="polite">
        <div className="mx-auto flex w-full max-w-[780px] flex-col gap-5">
          {msgs.length === 0 && <p className="max-w-[420px] text-muted">{scope ? c.emptyWith : c.emptyWithout}</p>}
          {msgs.map((m, i) => m.role === "q" ? (
            <div key={i} className="max-w-[80%] self-end rounded-xl rounded-br-sm bg-accent px-4 py-2.5 text-accent-ink">
              {m.voice && <span className="mr-1.5 text-xs opacity-80">{c.voiceTag}</span>}{m.parts.join("")}
            </div>
          ) : (
            <article key={i} style={{ fontSize: "var(--read)" }} className="rounded-xl border border-line bg-panel px-5 py-4 font-serif leading-relaxed">
              <p className="whitespace-pre-line">
                {m.note && c.notes[m.note]}
                {m.parts.map((p, j) => typeof p === "string" ? p : (
                  <button key={j} title={[p.tip, p.quote].filter(Boolean).join("\n")} onClick={() => onCite(p)}
                    className="mx-0.5 inline-grid h-[20px] min-w-[20px] -translate-y-px place-items-center rounded-md bg-mark px-1.5 align-middle font-sans text-[11px] font-semibold leading-none text-mark-ink transition hover:brightness-95 active:scale-95">{p.n}</button>
                ))}
              </p>
              {!!m.conflicts?.length && <section className="mt-3 rounded-lg border border-line p-3">
                <h2 className="font-sans text-sm font-semibold">{c.conflicts}</h2>
                <ul className="mt-2 space-y-2">{m.conflicts.map((cite) => (
                  <li key={cite.n}><button className="text-left underline" onClick={() => onCite(cite)}>{cite.tip}</button> · {cite.quote}</li>
                ))}</ul>
              </section>}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 font-sans text-xs">
                {m.badges?.map((b) => (
                  <span key={b.k ?? b.t} className="flex items-center gap-1.5 rounded-full bg-soft px-2.5 py-0.5 text-ink">
                    <i className={`h-1.5 w-1.5 rounded-full ${b.w ? "bg-warn" : "bg-accent"}`} />{b.k ? c.badges[b.k] : b.t}
                  </span>
                ))}
                <button onClick={() => onSave(m)} className="btn btn-ghost btn-sm ml-auto"><Icon n="note" size={14} />{c.toNotes}</button>
              </div>
            </article>
          ))}
          <div ref={end} />
        </div>
      </div>

      {voice ? <Voice onTurn={onVoiceTurn} onClose={() => setVoice(false)} /> : (
        <div className="mx-auto flex w-full max-w-[780px] flex-col gap-2 px-4 pb-4 pt-1.5 md:px-6">
          <div className="flex flex-wrap gap-2">
            {SUGG.map((s) => (
              <button key={s} onClick={() => send(s)} className="chip">{s}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex items-center gap-1 rounded-2xl border border-line bg-panel p-1.5 transition-colors focus-within:border-accent">
            <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={c.question} placeholder={c.placeholder}
              className="min-w-0 flex-1 bg-transparent px-3 py-2.5 outline-none" autoComplete="off" />
            <button type="button" className="icon-btn" onClick={() => setVoice(true)} title={c.voiceMode} aria-label={c.voiceMode}><Icon n="mic" /></button>
            <button className="icon-btn icon-btn-solid rounded-xl" disabled={!q.trim()} title={c.send} aria-label={c.send}><Icon n="send" /></button>
          </form>
        </div>
      )}
    </main>
  );
}
