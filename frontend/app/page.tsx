"use client";
import { useEffect, useState } from "react";
import AuthScreen from "@/components/AuthScreen";
import Chat from "@/components/Chat";
import Notes from "@/components/Notes";
import RightPanel from "@/components/RightPanel";
import Settings from "@/components/Settings";
import Sidebar from "@/components/Sidebar";
import Studio from "@/components/Studio";
import Viewer from "@/components/Viewer";
import { DEFAULT_PREFS, NOTEBOOKS, SOURCES, fileToSource, makeArtifact, reply } from "@/lib/mock";
import { Icon, type IconName } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { applyPrefs } from "@/lib/theme";
import type { ArtKind, Cite, Loc, NbData, Msg, Notebook, Prefs, Tab, User } from "@/lib/types";
import { localMedia } from "@/lib/media";
import { usePersisted } from "@/lib/usePersisted";

type View = "src" | "chat" | "view";
const NAV: [View, IconName][] = [["src", "book"], ["chat", "chat"], ["view", "layers"]];
const empty = (): NbData => ({ sources: [], msgs: [], notes: [], arts: [] });
const plain = (m: Msg) => m.parts.map((p) => (typeof p === "string" ? p : `[${p.n}]`)).join("").trim();
let uid = Date.now();

export default function Page() {
  const [user, setUser, ready] = usePersisted<User | null>("arn.session", null);
  if (!ready) return null;
  if (!user) return <AuthScreen onAuth={setUser} />;
  return <Workspace key={user.email} user={user} setUser={setUser} />;
}

function Workspace({ user, setUser }: { user: User; setUser: (user: User | null) => void }) {
  const { t } = useI18n();
  const [prefs, setPrefs] = usePersisted<Prefs>("arn.prefs", DEFAULT_PREFS);
  const [nbs, setNbs] = useState<Notebook[]>(NOTEBOOKS);
  const [nb, setNb] = useState(NOTEBOOKS[0].id);
  const [data, setData] = useState<Record<string, NbData>>(() => ({
    nb1: { ...empty(), sources: SOURCES, msgs: [{ role: "q", parts: ["Чем Raft отличается от Paxos?"] }, reply("Raft Paxos", SOURCES)] },
    nb2: empty(),
  }));
  const [open, setOpen] = useState<{ id: number; loc: Loc } | null>(null);
  const [view, setView] = useState<View>("chat");
  const [tab, setTab] = useState<Tab>("src");
  const [voice, setVoice] = useState(false);
  const [settings, setSettings] = useState(false);
  const [layout, setLayout] = usePersisted<{ l: boolean; r: boolean }>("arn.layout", { l: true, r: true });

  const key = "arn.workspace:" + user.email;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw);
        setNbs(saved.nbs);
        setNb(saved.nb);
        setData(saved.data);
      }
    } catch {}
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(key, JSON.stringify({ nbs, nb, data })); } catch {}
  }, [loaded, key, nbs, nb, data]);

  const cur = data[nb] ?? empty();
  const patch = (f: (r: NbData) => NbData) => setData((d) => ({ ...d, [nb]: f(d[nb] ?? empty()) }));
  const { sources, msgs, notes, arts } = cur;

  useEffect(() => {
    applyPrefs(prefs);
    const mq = matchMedia("(prefers-color-scheme:dark)"), h = () => applyPrefs(prefs);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [prefs]);

  // Имитация фоновых задач (позже: SSE/WebSocket со статусами обработки и генерации)
  useEffect(() => {
    const i = setInterval(() => setData((d) => Object.fromEntries(Object.entries(d).map(([k, r]) => [k, {
      ...r,
      sources: r.sources.map((s) => {
        if (s.status === "queued") return { ...s, status: "processing" as const };
        if (s.status !== "processing") return s;
        const p = (s.progress ?? 0) + 7;
        return p >= 100 ? { ...s, status: "ready" as const, progress: 100, active: true } : { ...s, progress: p };
      }),
      arts: r.arts.map((a) => {
        if (a.status !== "generating") return a;
        const p = a.progress + 10;
        return p >= 100 ? { ...a, status: "ready" as const, progress: 100 } : { ...a, progress: p };
      }),
    }]))), 500);
    return () => clearInterval(i);
  }, []);

  // Alt+1 скрыть/показать источники, Alt+2 материалы
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === "1") { e.preventDefault(); setLayout({ ...layout, l: !layout.l }); }
      if (e.key === "2") { e.preventDefault(); setLayout({ ...layout, r: !layout.r }); }
    };
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  });
  const cycleTheme = () => setPrefs({ ...prefs, mode: ({ system: "light", light: "dark", dark: "system" } as const)[prefs.mode] });

  const upd = (id: number, f: (s: NbData["sources"][number]) => NbData["sources"][number]) => patch((r) => ({ ...r, sources: r.sources.map((s) => (s.id === id ? f(s) : s)) }));
  const ask = (q: string) => {
    const at = nb;
    patch((r) => ({ ...r, msgs: [...r.msgs, { role: "q", parts: [q] }] }));
    setTimeout(() => setData((d) => ({ ...d, [at]: { ...d[at], msgs: [...d[at].msgs, reply(q, d[at].sources)] } })), 500);
  };
  const voiceTurn = (q: string): Msg => {
    const a = reply(q, sources);
    patch((r) => ({ ...r, msgs: [...r.msgs, { role: "q", parts: [q], voice: true }, a] }));
    return a;
  };
  const addNote = (text: string, from?: string, cite?: Cite, fromKey?: "assistant") => patch((r) => ({ ...r, notes: [{ id: ++uid, text, from, fromKey, cite }, ...r.notes] }));
  const openNotes = () => { setTab("notes"); setView("view"); };
  const make = (k: ArtKind) => patch((r) => ({ ...r, arts: [makeArtifact(k, ++uid, r.sources), ...r.arts] }));
  const addFiles = async (files: File[]) => {
    const entries = await Promise.all(files.map(async (file) => {
      const source = fileToSource(file, ++uid);
      try {
        if (source.lines) {
          const mediaKey = key + ":" + source.id;
          await localMedia(mediaKey, file);
          return { ...source, mediaKey };
        }
        if (/\.(txt|md)$/i.test(file.name)) {
          const content = await file.text();
          return { ...source, paras: content.split(/\r?\n\s*\r?\n/).filter((t) => t.trim()).map((t, i) => ({ pg: i + 1, t })) };
        }
        return source;
      } catch {
        return { ...source, status: "failed" as const, reasonKey: "readFail" as const };
      }
    }));
    patch((r) => ({ ...r, sources: [...entries, ...r.sources] }));
  };
  const newNb = (title: string) => { const id = `nb${++uid}`; setNbs((l) => [...l, { id, title }]); setData((d) => ({ ...d, [id]: empty() })); setNb(id); setOpen(null); };
  const openCite = (c: Cite) => { setOpen({ id: c.id, loc: c.loc }); setTab("src"); setView("view"); };

  if (!loaded) return null;
  const scope = sources.filter((s) => s.active && s.status === "ready").length;
  const show = (v: View) => (view === v ? "flex" : "hidden md:flex");

  return (
    <div className="flex h-dvh flex-col" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] md:[grid-template-columns:var(--cols)]"
        style={{ ["--cols" as string]: `${layout.l ? "clamp(240px,22vw,300px)" : "0px"} minmax(0,1fr) ${layout.r ? "clamp(320px,30vw,420px)" : "0px"}` } as React.CSSProperties}>
        <div className={`${show("src")} min-h-0 min-w-0 flex-col overflow-hidden [&>*]:flex-1 ${layout.l ? "" : "md:invisible"}`}>
          <Sidebar notebooks={nbs} nb={nb} sources={sources} user={user} onSettings={() => setSettings(true)}
            onNb={(id) => { setNb(id); setOpen(null); setVoice(false); }} onNewNb={newNb}
            onFiles={addFiles}
            onToggle={(id) => upd(id, (s) => ({ ...s, active: !s.active }))}
            onOpen={(id) => { setOpen({ id, loc: {} }); setTab("src"); setView("view"); }}
            onRetry={(id) => upd(id, (s) => ({ ...s, status: "queued", progress: 0, active: false, reason: undefined }))}
            onDelete={(id) => { const mediaKey = sources.find((s) => s.id === id)?.mediaKey; if (mediaKey) void localMedia(mediaKey, null).catch(() => {}); patch((r) => ({ ...r, sources: r.sources.filter((s) => s.id !== id) })); if (open?.id === id) setOpen(null); }} />
        </div>
        <div className={`${show("chat")} min-h-0 min-w-0 flex-col [&>*]:flex-1`}>
          <Chat title={nbs.find((b) => b.id === nb)?.title ?? ""} msgs={msgs} scope={scope} onAsk={ask} onCite={openCite}
            onSave={(m) => { addNote(plain(m), undefined, undefined, "assistant"); openNotes(); }}
            onVoiceTurn={voiceTurn} voice={voice} setVoice={setVoice}
            left={layout.l} right={layout.r} onLeft={() => setLayout({ ...layout, l: !layout.l })} onRight={() => setLayout({ ...layout, r: !layout.r })}
            mode={prefs.mode} onTheme={cycleTheme} />
        </div>
        <aside className={`${show("view")} min-h-0 min-w-0 flex-col overflow-auto border-l border-line bg-panel ${layout.r ? "p-4" : "p-4 md:invisible md:overflow-hidden md:border-0 md:p-0"}`}>
          <RightPanel tab={tab} setTab={setTab}>
            {tab === "src" && <Viewer source={sources.find((s) => s.id === open?.id)} loc={open?.loc} onClip={(t, cite) => { addNote(t, cite.tip, cite); setTab("notes"); }} />}
            {tab === "notes" && <Notes notes={notes} onCite={openCite} onAdd={(t) => addNote(t)}
              onEdit={(id, t) => patch((r) => ({ ...r, notes: r.notes.map((n) => (n.id === id ? { ...n, text: t } : n)) }))}
              onDelete={(id) => patch((r) => ({ ...r, notes: r.notes.filter((n) => n.id !== id) }))} />}
            {tab === "studio" && <Studio arts={arts} scope={scope} onMake={make} onVoice={() => { setVoice(true); setView("chat"); }} />}
          </RightPanel>
        </aside>
      </div>
      <nav className="tabbar" aria-label={t.nav.label}>
        {NAV.map(([v, ic]) => (
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
            <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${view === v ? "bg-soft" : ""}`}><Icon n={ic} size={20} /></span>{t.nav[v === "src" ? "sources" : v === "chat" ? "chat" : "materials"]}
          </button>
        ))}
      </nav>
      <Settings open={settings} onClose={() => setSettings(false)} user={user} prefs={prefs} onPrefs={setPrefs}
        onName={(name) => setUser({ ...user, name })}
        onLogout={() => { setSettings(false); setUser(null); }} />
    </div>
  );
}
