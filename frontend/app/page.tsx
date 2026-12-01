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
import { DEFAULT_PREFS } from "@/lib/config";
import { Icon, type IconName } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { applyPrefs } from "@/lib/theme";
import type { ArtKind, Cite, Loc, NbData, Msg, Notebook, Prefs, Source, Tab, User } from "@/lib/types";
import { localMedia } from "@/lib/media";
import { usePersisted } from "@/lib/usePersisted";
import { cancelSource, createArtifact, createNote, createNotebook, deleteArtifact, deleteNote, deleteSource, getArtifactAudio, getArtifacts, getMessages, getNotes, getNotebooks, getSettings, getSourceContent, getSourceFile, getSources, logout as apiLogout, retrySource, restoreSession, setSourceActive, speakText, streamAsk, updateNote, updateProfileName, updateSettings, uploadSource, type AccountSettings, type ArtifactRecord, type NoteRecord, type SourceRecord, type StoredMessage } from "@/lib/api";

type View = "src" | "chat" | "view";
const NAV: [View, IconName][] = [["src", "book"], ["chat", "chat"], ["view", "layers"]];
const empty = (): NbData => ({ sources: [], msgs: [], notes: [], arts: [] });
const plain = (m: Msg) => m.parts.map((p) => (typeof p === "string" ? p : `[${p.n}]`)).join("").trim();
const firstCitation = (m: Msg) => m.parts.find((part): part is Cite => typeof part !== "string");
function toSource(s: SourceRecord): NbData["sources"][number] {
  return { id: s.id, title: s.title, kind: s.kind, status: s.status, active: s.active, progress: s.status === "ready" ? 100 : undefined, reason: s.reason ?? undefined };
}

function toMessage(m: StoredMessage): Msg {
  if (m.role === "user") return { role: "q", parts: [m.text] };
  const citations = new Map(m.citations.filter((c) => c.source_id !== null).map((c) => [c.n, {
    n: c.n, id: c.source_id!, loc: { ...(c.chunk_idx !== null && c.chunk_idx !== undefined ? { p: c.chunk_idx } : c.page !== null ? { p: Math.max(0, c.page - 1) } : {}), ...(c.start_s !== null ? { t: c.start_s } : {}) },
    tip: c.filename ?? "Источник", quote: c.quote,
  } satisfies Cite]));
  const parts: Msg["parts"] = [];
  const marker = /\[(\d+)\]/g;
  let cursor = 0;
  for (const match of m.text.matchAll(marker)) {
    const start = match.index ?? 0;
    if (start > cursor) parts.push(m.text.slice(cursor, start));
    const cite = citations.get(Number(match[1]));
    if (cite) parts.push(cite); else parts.push(match[0]);
    cursor = start + match[0].length;
  }
  if (cursor < m.text.length) parts.push(m.text.slice(cursor));
  if (!parts.length) parts.push(m.text);
  return { role: "a", parts, badges: [{ k: m.evidence === "grounded" ? "found" : "insufficient", w: m.evidence !== "grounded" }], tokensUsed: m.tokens_used, tokensEstimated: m.tokens_estimated };
}

function toNote(n: NoteRecord): NbData["notes"][number] {
  return {
    id: n.id, text: n.text,
    ...(n.origin === "answer" ? { fromKey: "assistant" as const } : {}),
    ...(n.origin === "highlight" ? { from: n.source_title ?? undefined } : {}),
    ...(n.source_id !== null ? { cite: { n: 1, id: n.source_id, tip: n.source_title ?? "Источник", quote: n.quote ?? undefined,
      loc: { ...(n.page !== null ? { p: Math.max(0, n.page - 1) } : {}), ...(n.start_s !== null ? { t: n.start_s } : {}) } } } : {}),
  };
}

function toArtifact(a: ArtifactRecord): NbData["arts"][number] {
  return { id: a.id, kind: a.kind, title: a.title, status: a.status, progress: a.progress, lines: a.lines, quiz: a.quiz, error: a.error ?? undefined, tokensUsed: a.tokens_used, tokensEstimated: a.tokens_estimated };
}

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    restoreSession().then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);
  if (!ready) return <div className="grid h-dvh place-items-center text-sm text-muted">AI Research Notebook</div>;
  if (!user) return <AuthScreen onAuth={setUser} />;
  return <Workspace key={user.email} user={user} setUser={setUser} />;
}

function Workspace({ user, setUser }: { user: User; setUser: (user: User | null) => void }) {
  const { t, lang, setLang } = useI18n();
  const [prefs, setPrefs, prefsLoaded] = usePersisted<Prefs>("arn.prefs", DEFAULT_PREFS);
  const [settingsReady, setSettingsReady] = useState(false);
  const [nbs, setNbs] = useState<Notebook[]>([]);
  const [nb, setNb] = useState(0);
  const [data, setData] = useState<Record<string, NbData>>({});
  const [open, setOpen] = useState<{ id: number; loc: Loc } | null>(null);
  const [view, setView] = useState<View>("chat");
  const [tab, setTab] = useState<Tab>("src");
  const [voice, setVoice] = useState(false);
  const [settings, setSettings] = useState(false);
  const [layout, setLayout] = usePersisted<{ l: boolean; r: boolean }>("arn.layout", { l: true, r: true });

  useEffect(() => {
    let cancelled = false;
    getSettings().then((remote) => {
      if (cancelled) return;
      setPrefs({ mode: remote.theme, accent: remote.accent, size: remote.size, brief: remote.brief });
      setLang(remote.language);
    }).catch(() => {
      // Keep the browser preference fallback if the settings endpoint is unavailable.
    }).finally(() => { if (!cancelled) setSettingsReady(true); });
    return () => { cancelled = true; };
  }, [prefsLoaded, setLang]);

  useEffect(() => {
    if (!settingsReady) return;
    const payload: AccountSettings = { theme: prefs.mode, language: lang, accent: prefs.accent, size: prefs.size, brief: prefs.brief };
    const timer = setTimeout(() => updateSettings(payload).catch(() => {
      // Local preferences remain usable if saving account settings fails.
    }), 300);
    return () => clearTimeout(timer);
  }, [settingsReady, prefs, lang]);

  const key = "arn.workspace:" + user.id;
  const [loaded, setLoaded] = useState(false);
  const [workspaceError, setWorkspaceError] = useState("");
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      let saved: { nb?: number; data?: Record<string, NbData> } = {};
      try { saved = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
      if (saved.data) setData(saved.data);
      let notebooks = await getNotebooks();
      if (!notebooks.length) notebooks = [await createNotebook(t.sidebar.newNotebook)];
      if (cancelled) return;
      setNbs(notebooks);
      setNb(notebooks.some((item) => item.id === saved.nb) ? saved.nb! : notebooks[0].id);
      setLoaded(true);
    };
    init().catch((error) => { if (!cancelled) { setWorkspaceError(error instanceof Error ? error.message : "Не удалось загрузить блокноты"); setLoaded(true); } });
    return () => { cancelled = true; };
  }, [key, t.sidebar.newNotebook]);
  useEffect(() => {
    if (!loaded || !nb) return;
    let cancelled = false;
    Promise.all([getSources(nb), getMessages(nb), getNotes(nb), getArtifacts(nb)]).then(([remoteSources, remoteMessages, remoteNotes, remoteArtifacts]) => {
      if (cancelled) return;
      setData((current) => {
        const previous = current[String(nb)] ?? empty();
        const cachedSources = new Map(previous.sources.map((source) => [source.id, source]));
        return { ...current, [nb]: { ...previous, sources: remoteSources.map((row) => ({ ...cachedSources.get(row.id), ...toSource(row) })), msgs: remoteMessages.map(toMessage), notes: remoteNotes.map(toNote), arts: remoteArtifacts.map(toArtifact) } };
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [nb, loaded]);
  // Cache server-backed notebook content locally for quick startup.
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(key, JSON.stringify({ nbs, nb, data })); } catch {}
  }, [loaded, key, nbs, nb, data]);

  const cur = data[String(nb)] ?? empty();
  const patch = (f: (r: NbData) => NbData) => setData((d) => ({ ...d, [nb]: f(d[nb] ?? empty()) }));
  const { sources, msgs, notes, arts } = cur;

  useEffect(() => {
    applyPrefs(prefs);
    const mq = matchMedia("(prefers-color-scheme:dark)"), h = () => applyPrefs(prefs);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [prefs]);

  // Refresh source status while ingestion runs in the API.
  useEffect(() => {
    if (!loaded || !nb || (!sources.some((s) => s.status === "queued" || s.status === "processing") && !arts.some((a) => a.status === "generating"))) return;
    const i = setInterval(() => {
      Promise.all([getSources(nb), getArtifacts(nb)]).then(([rows, artifacts]) => setData((d) => {
        const current = d[String(nb)] ?? empty();
        const loadedSources = new Map(current.sources.map((source) => [source.id, source]));
        return { ...d, [nb]: {
          ...current,
          // Polling refreshes status without discarding text/media already loaded in Viewer.
          sources: rows.map((row) => ({ ...loadedSources.get(row.id), ...toSource(row) })),
          arts: artifacts.map(toArtifact),
        } };
      })).catch(() => {});
    }, 2500);
    return () => clearInterval(i);
  }, [loaded, nb, sources, arts]);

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

  const ask = async (q: string, viaVoice = false): Promise<Msg> => {
    const at = nb;
    const question: Msg = { role: "q", parts: [q], voice: viaVoice };
    const placeholder: Msg = { role: "a", parts: [] };
    patch((r) => ({ ...r, msgs: [...r.msgs, question, placeholder] }));
    let streamed = "";
    try {
      await streamAsk(at, q, (token) => {
        streamed += token;
        setData((d) => {
          const current = d[String(at)] ?? empty();
          const msgs = [...current.msgs];
          msgs[msgs.length - 1] = { role: "a", parts: [streamed] };
          return { ...d, [at]: { ...current, msgs } };
        });
      }, viaVoice, lang);
      const messages = await getMessages(at);
      const converted = messages.map(toMessage);
      setData((d) => ({ ...d, [at]: { ...(d[String(at)] ?? empty()), msgs: converted } }));
      return converted[converted.length - 1] ?? placeholder;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Ошибка запроса";
      const failed: Msg = { role: "a", parts: [streamed || reason], badges: [{ k: "none", w: true }] };
      setData((d) => {
        const current = d[String(at)] ?? empty();
        const msgs = [...current.msgs];
        msgs[msgs.length - 1] = failed;
        return { ...d, [at]: { ...current, msgs } };
      });
      return failed;
    }
  };
  const addNote = async (text: string, from?: string, cite?: Cite, fromKey?: "assistant"): Promise<boolean> => {
    try {
      const created = await createNote(nb, { text, origin: fromKey ? "answer" : cite ? "highlight" : "manual", cite });
      patch((r) => ({ ...r, notes: [toNote(created), ...r.notes] }));
      return true;
    } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось сохранить заметку"); return false; }
  };
  const openNotes = () => { setTab("notes"); setView("view"); };
  const make = async (k: ArtKind) => {
    try {
      await createArtifact(nb, k);
      const artifacts = await getArtifacts(nb);
      patch((r) => ({ ...r, arts: artifacts.map(toArtifact) }));
    } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось создать материал"); }
  };
  const removeArtifact = async (id: string): Promise<boolean> => {
    try {
      await deleteArtifact(nb, id);
      patch((r) => ({ ...r, arts: r.arts.filter((artifact) => artifact.id !== id) }));
      return true;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Не удалось удалить материал");
      return false;
    }
  };
  const loadArtifactAudio = async (id: string) => {
    try {
      const blob = await getArtifactAudio(nb, id);
      const url = URL.createObjectURL(blob);
      patch((r) => ({ ...r, arts: r.arts.map((a) => a.id === id ? { ...a, audioUrl: url } : a) }));
    } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось загрузить аудио"); }
  };
  const addFiles = async (files: File[]) => {
    const results = await Promise.allSettled(files.map((file) => uploadSource(nb, file)));
    try {
      const rows = await getSources(nb);
      setData((d) => ({ ...d, [nb]: { ...(d[String(nb)] ?? empty()), sources: rows.map(toSource) } }));
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Не удалось обновить список файлов");
    }
    const failed = results.flatMap((result, index) => result.status === "rejected"
      ? [`${files[index].name}: ${result.reason instanceof Error ? result.reason.message : "ошибка загрузки"}`]
      : []);
    if (failed.length) window.alert(`Не удалось загрузить ${failed.length} файл(а):\n${failed.join("\n")}`);
  };
  const newNb = async (title: string) => {
    try {
      const created = await createNotebook(title);
      setNbs((list) => [...list, created]); setData((d) => ({ ...d, [created.id]: empty() })); setNb(created.id); setOpen(null);
    } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось создать блокнот"); }
  };
  const openSource = async (id: number, loc: Loc = {}) => {
    const source = sources.find((item) => item.id === id);
    if (!source) return;
    if (source.paras || source.lines) {
      setOpen({ id, loc }); setTab("src"); setView("view");
      return;
    }
    try {
      const chunks = await getSourceContent(id);
      let materialized: Source = source.kind === "audio"
        ? { ...source, lines: chunks.map((c) => ({ t: c.start_s ?? 0, s: c.text })), dur: chunks[chunks.length - 1]?.end_s ?? 0 }
        : { ...source, paras: chunks.map((c) => ({ pg: c.page ?? 1, t: c.text })) };
      if (source.kind === "audio") {
        const mediaKey = `${key}:${id}`;
        const file = await getSourceFile(id);
        await localMedia(mediaKey, new File([file], source.title));
        materialized = { ...materialized, mediaKey };
      }
      setData((d) => ({ ...d, [nb]: { ...(d[String(nb)] ?? empty()), sources: (d[String(nb)]?.sources ?? []).map((s) => s.id === id ? materialized : s) } }));
      setOpen({ id, loc }); setTab("src"); setView("view");
    } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось открыть источник"); }
  };
  const openCite = (c: Cite) => { void openSource(c.id, c.loc); };

  if (!loaded) return null;
  if (!nbs.length) return <div className="grid h-dvh place-items-center p-6 text-center text-warn" role="alert">{workspaceError || "Не удалось подключиться к API"}</div>;
  const scope = sources.filter((s) => s.active && s.status === "ready").length;
  const pane = (v: View, open: boolean) =>
    `${view === v ? "flex" : "max-md:hidden"} ${open ? "md:flex" : "md:hidden"} min-h-0 min-w-0 flex-col overflow-hidden`;

  return (
    <div className="flex h-dvh flex-col overflow-hidden" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid min-h-0 min-w-0 flex-1 overflow-hidden grid-rows-[minmax(0,1fr)] md:[grid-template-columns:var(--cols)]"
        style={{ ["--cols" as string]: `${layout.l ? "minmax(232px,272px)" : "0px"} minmax(0,1fr) ${layout.r ? "minmax(300px,380px)" : "0px"}` } as React.CSSProperties}>
        <div className={`${pane("src", layout.l)} md:col-start-1 [&>*]:min-h-0 [&>*]:flex-1`}>
          <Sidebar notebooks={nbs} nb={nb} sources={sources} user={user} onSettings={() => setSettings(true)}
            onNb={(id) => { setNb(id); setOpen(null); setVoice(false); }} onNewNb={newNb}
            onFiles={addFiles}
            onToggle={(id) => { const source = sources.find((s) => s.id === id); if (source) void setSourceActive(id, !source.active).then(() => getSources(nb)).then((rows) => patch((r) => { const cached = new Map(r.sources.map((item) => [item.id, item])); return { ...r, sources: rows.map((row) => ({ ...cached.get(row.id), ...toSource(row) })) }; })).catch((error) => window.alert(error.message)); }}
            onFavorite={(id) => patch((r) => ({ ...r, sources: r.sources.map((source) => source.id === id ? { ...source, favorite: !source.favorite } : source) }))}
            onOpen={(id) => { void openSource(id); }}
            onRetry={(id) => { void retrySource(id).then(() => getSources(nb)).then((rows) => patch((r) => { const cached = new Map(r.sources.map((item) => [item.id, item])); return { ...r, sources: rows.map((row) => ({ ...cached.get(row.id), ...toSource(row) })) }; })).catch((error) => window.alert(error.message)); }}
            onCancel={(id) => { void cancelSource(id).then(() => getSources(nb)).then((rows) => patch((r) => ({ ...r, sources: rows.map(toSource) }))).catch((error) => window.alert(error.message)); }}
            onDelete={(id) => { const mediaKey = sources.find((s) => s.id === id)?.mediaKey; void deleteSource(id).then(() => { if (mediaKey) void localMedia(mediaKey, null).catch(() => {}); patch((r) => ({ ...r, sources: r.sources.filter((s) => s.id !== id) })); if (open?.id === id) setOpen(null); }).catch((error) => window.alert(error.message)); }} />
        </div>
        <div className={`${pane("chat", true)} md:col-start-2 bg-bg [&>*]:min-h-0 [&>*]:flex-1`}>
          <Chat title={nbs.find((b) => b.id === nb)?.title ?? ""} notebookId={nb} msgs={msgs} scope={scope} onAsk={ask} onCite={openCite} onSpeak={speakText}
            onSave={(m) => { void addNote(plain(m), undefined, firstCitation(m), "assistant"); openNotes(); }}
            onVoiceResult={() => { void getMessages(nb).then((items) => setData((d) => ({ ...d, [nb]: { ...(d[String(nb)] ?? empty()), msgs: items.map(toMessage) } }))).catch(() => {}); }} voice={voice} setVoice={setVoice}
            left={layout.l} right={layout.r} onLeft={() => setLayout({ ...layout, l: !layout.l })} onRight={() => setLayout({ ...layout, r: !layout.r })}
            mode={prefs.mode} onTheme={cycleTheme} />
        </div>
        <aside className={`${pane("view", layout.r)} md:col-start-3 border-l border-line bg-panel`}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col p-3 sm:p-4">
          <RightPanel tab={tab} setTab={setTab}>
            {tab === "src" && <Viewer source={sources.find((s) => s.id === open?.id)} loc={open?.loc}
              onClip={(t, cite) => { void addNote(t, cite.tip, cite).then((ok) => { if (ok) openNotes(); }); }}
              onSaveSource={(source) => { void addNote(`Источник: ${source.title}`, source.title, { n: 1, id: source.id, tip: source.title, quote: source.title, loc: {} }).then((ok) => { if (ok) openNotes(); }); }} />}
            {tab === "notes" && <Notes notes={notes} onCite={openCite} onAdd={(t) => addNote(t)}
              onEdit={async (id, text) => { try { const updated = await updateNote(nb, id, text); patch((r) => ({ ...r, notes: r.notes.map((n) => n.id === id ? toNote(updated) : n) })); return true; } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось сохранить заметку"); return false; } }}
              onDelete={(id) => { void deleteNote(nb, id).then(() => patch((r) => ({ ...r, notes: r.notes.filter((n) => n.id !== id) }))).catch((error) => window.alert(error.message)); }} />}
            {tab === "studio" && <Studio arts={arts} scope={scope} onMake={make} onVoice={() => { setVoice(true); setView("chat"); }} onLoadAudio={(id) => { void loadArtifactAudio(id); }} onDelete={removeArtifact} />}
          </RightPanel>
          </div>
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
        onName={async (name) => { try { setUser(await updateProfileName(name)); } catch (error) { window.alert(error instanceof Error ? error.message : "Не удалось сохранить профиль"); } }}
        onLogout={() => { setSettings(false); void apiLogout().finally(() => setUser(null)); }} />
    </div>
  );
}
