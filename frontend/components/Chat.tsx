"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Cite, Msg, Prefs } from "@/lib/types";
import LangToggle from "./LangToggle";
import ModelPicker from "./ModelPicker";
import Voice from "./Voice";
import { Icon } from "./ui";

const THEME_KEY = { system: "themeAuto", light: "themeLight", dark: "themeDark" } as const;
const THEME_ICON = { system: "auto", light: "sun", dark: "moon" } as const;

function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");
  return <>{lines.map((line, index) => {
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*]\s*(.+)$/);
    const body = heading?.[2] ?? bullet?.[1] ?? line;
    const inline = body.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\x60[^\x60]+\x60)/g).map((part, partIndex) => {
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={partIndex}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("*") && part.endsWith("*")) return <em key={partIndex}>{part.slice(1, -1)}</em>;
      if (part.startsWith("\x60") && part.endsWith("\x60")) return <code key={partIndex} className="rounded bg-soft px-1 font-sans text-[0.9em]">{part.slice(1, -1)}</code>;
      return part;
    });
    return <span key={index} className={heading ? "block pb-1 pt-2 font-sans font-semibold" : bullet ? "block pl-3" : ""}>
      {bullet && <span aria-hidden="true">• </span>}{inline}{index < lines.length - 1 && <br />}
    </span>;
  })}</>;
}

function citedSources(message: Msg): Cite[] {
  const unique = new Map<number, Cite>();
  for (const part of message.parts) if (typeof part !== "string") unique.set(part.id, part);
  return [...unique.values()];
}

type Props = {
  title: string; notebookId: number; msgs: Msg[]; scope: number; onAsk: (q: string) => Promise<unknown> | void; onCite: (c: Cite) => void; onSave: (m: Msg) => void;
  onVoiceResult: () => void; voice: boolean; setVoice: (v: boolean) => void;
  left: boolean; right: boolean; onLeft: () => void; onRight: () => void; mode: Prefs["mode"]; onTheme: () => void;
};


export default function Chat({ title, notebookId, msgs, scope, onAsk, onCite, onSave, onVoiceResult, voice, setVoice, left, right, onLeft, onRight, mode, onTheme }: Props) {
  const { t, f } = useI18n();
  const c = t.chat;
  const SUGG = c.suggestions;
  const themeName = c[THEME_KEY[mode]];
  const [q, setQ] = useState("");
  const [sending, setSending] = useState(false);
  const [atLatest, setAtLatest] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: msgs.length > 1 ? "smooth" : "auto" });
  }, [msgs]);
  const send = (t: string) => {
    const value = t.trim();
    if (!value || sending) return;
    setSending(true); setQ("");
    void Promise.resolve(onAsk(value)).finally(() => setSending(false));
  };

  return (
    <main className="relative flex min-h-0 min-w-0 flex-col overflow-hidden">
      <header className="relative z-20 flex h-14 shrink-0 items-center gap-1 border-b border-line bg-panel px-2 md:px-3">
        <button className="icon-btn hidden md:grid" onClick={onLeft} aria-pressed={left} aria-label={left ? c.hideSources : c.showSources} title={c.sourcesTitle}><Icon n="panelL" /></button>
        <div className="min-w-0 flex-1 px-1.5">
          <h1 className="truncate font-display text-[17px] font-semibold tracking-tight md:text-[20px]">{title}</h1>
          <p className="truncate text-xs text-muted">{f(c.scope, { n: scope })}</p>
        </div>
        <ModelPicker variant="compact" />
        <LangToggle className="mx-0.5 shrink-0" />
        <button className="icon-btn" onClick={onTheme} title={f(c.themeTitle, { mode: themeName })} aria-label={f(c.themeAria, { mode: themeName })}><Icon n={THEME_ICON[mode]} /></button>
        <button className="icon-btn hidden md:grid" onClick={onRight} aria-pressed={right} aria-label={right ? c.hideMaterials : c.showMaterials} title={c.materialsTitle}><Icon n="panelR" /></button>
      </header>

      <div ref={scroller} onScroll={(event) => {
        const el = event.currentTarget;
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
        stickToBottom.current = atBottom;
        setAtLatest(atBottom);
      }} className="chat-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto overscroll-y-auto px-4 py-5 md:px-6" aria-label={c.history} aria-live="polite" tabIndex={0}>
        <div className="mx-auto flex w-full max-w-[760px] shrink-0 flex-col gap-4">
          {msgs.length === 0 && (
            <div className="mt-6 rounded-2xl border border-line bg-panel px-5 py-6 shadow-[var(--elev)] sm:mt-10 sm:px-7">
              <p className="font-display text-[22px] font-semibold tracking-tight">{title}</p>
              <p className="mt-2 max-w-[440px] leading-relaxed text-muted">{scope ? c.emptyWith : c.emptyWithout}</p>
            </div>
          )}
          {msgs.map((m, i) => m.role === "q" ? (
            <div key={i} className="max-w-[min(80%,36rem)] self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-accent px-4 py-2.5 leading-relaxed text-accent-ink shadow-sm">
              {m.voice && <span className="mr-1.5 text-xs opacity-80">{c.voiceTag}</span>}{m.parts.join("")}
            </div>
          ) : (
            <article key={i} style={{ fontSize: "var(--read)" }} className="min-w-0 rounded-2xl border border-line bg-panel px-4 py-4 font-serif leading-relaxed shadow-[var(--elev)] sm:px-5">
              <p className="whitespace-pre-line">
                {m.note && c.notes[m.note]}
                {m.parts.map((p, j) => typeof p === "string" ? <FormattedText key={j} text={p} /> : (
                  <button key={j} title={[p.tip, p.quote].filter(Boolean).join("\n")} onClick={() => onCite(p)}
                    className="mx-0.5 inline-grid h-[20px] min-w-[20px] -translate-y-px place-items-center rounded-md bg-mark px-1.5 align-middle font-sans text-[11px] font-semibold leading-none text-mark-ink transition hover:brightness-95 active:scale-95">{p.n}</button>
                ))}
              </p>
              {citedSources(m).length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 font-sans text-xs">
                  <span className="text-muted">{c.usedSources}</span>
                  {citedSources(m).map((cite) => (
                    <button key={cite.id} onClick={() => onCite(cite)} title={cite.tip} className="chip max-w-full truncate px-2 py-1">{cite.tip}</button>
                  ))}
                </div>
              )}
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
                {m.tokensUsed !== undefined && <span className="rounded-full bg-soft px-2.5 py-0.5 text-muted">{f(c.tokens, { n: m.tokensUsed, mark: m.tokensEstimated ? "≈" : "" })}</span>}
                <button onClick={() => onSave(m)} className="btn btn-ghost btn-sm ml-auto"><Icon n="note" size={14} />{c.toNotes}</button>
              </div>
            </article>
          ))}
        </div>
      </div>
      {!atLatest && <button type="button" onClick={() => {
        const el = scroller.current;
        if (!el) return;
        stickToBottom.current = true;
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        setAtLatest(true);
      }} className="absolute bottom-24 right-5 z-10 rounded-full border border-line bg-panel px-4 py-2 text-xs font-medium text-ink shadow-[var(--elev)] hover:border-accent hover:bg-soft" aria-label={c.latest}>
        ↓ {c.latest}
      </button>}

      {voice ? <Voice notebookId={notebookId} onResult={onVoiceResult} onClose={() => setVoice(false)} /> : (
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-2 px-4 pb-4 pt-2 md:px-6">
          <div className="flex flex-wrap gap-2">
            {SUGG.map((s) => (
              <button key={s} onClick={() => send(s)} className="chip">{s}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="chat-composer flex items-center gap-1 rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--elev)] transition-colors focus-within:border-accent">
            <input value={q} disabled={sending} onChange={(e) => setQ(e.target.value)} aria-label={c.question} placeholder={c.placeholder}
              className="min-w-0 flex-1 bg-transparent px-3 py-2.5 outline-none" autoComplete="off" />
            <button type="button" className="icon-btn" onClick={() => setVoice(true)} title={c.voiceMode} aria-label={c.voiceMode}><Icon n="mic" /></button>
            <button className="icon-btn icon-btn-solid rounded-xl" disabled={sending || !q.trim()} title={c.send} aria-label={c.send}><Icon n="send" /></button>
          </form>
        </div>
      )}
    </main>
  );
}
