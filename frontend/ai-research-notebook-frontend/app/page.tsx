"use client";
import { useEffect, useState } from "react";
import AuthScreen from "@/components/AuthScreen";
import Chat from "@/components/Chat";
import Settings from "@/components/Settings";
import Sidebar from "@/components/Sidebar";
import Viewer from "@/components/Viewer";
import { DEFAULT_PREFS, SOURCES, reply } from "@/lib/mock";
import { applyPrefs } from "@/lib/theme";
import type { Cite, Loc, Msg, Prefs, Source, User } from "@/lib/types";
import { usePersisted } from "@/lib/usePersisted";

type View = "src" | "chat" | "view";
const NAV: [View, string][] = [["src", "Источники"], ["chat", "Чат"], ["view", "Просмотр"]];

export default function Page() {
  const [user, setUser, ready] = usePersisted<User | null>("arn.session", null);
  const [prefs, setPrefs] = usePersisted<Prefs>("arn.prefs", DEFAULT_PREFS);
  const [sources, setSources] = useState<Source[]>(SOURCES);
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ role: "q", parts: ["Чем Raft отличается от Paxos?"] }, reply("Raft Paxos", SOURCES)]);
  const [open, setOpen] = useState<{ id: number; loc: Loc } | null>(null);
  const [view, setView] = useState<View>("chat");
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    applyPrefs(prefs);
    const mq = matchMedia("(prefers-color-scheme:dark)"), h = () => applyPrefs(prefs);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [prefs]);

  // Имитация фоновой обработки (позже: SSE/WebSocket со статусами)
  useEffect(() => {
    if (!sources.some((s) => s.status === "processing")) return;
    const i = setInterval(() => setSources((all) => all.map((s) => {
      if (s.status !== "processing") return s;
      const p = (s.progress ?? 0) + 7;
      return p >= 100 ? { ...s, status: "ready", progress: 100, active: true } : { ...s, progress: p };
    })), 500);
    return () => clearInterval(i);
  }, [sources]);

  const upd = (id: number, f: (s: Source) => Source) => setSources((all) => all.map((s) => (s.id === id ? f(s) : s)));
  const ask = (q: string) => {
    setMsgs((m) => [...m, { role: "q", parts: [q] }]);
    setTimeout(() => setMsgs((m) => [...m, reply(q, sources)]), 500);
  };
  const openCite = (c: Cite) => { setOpen({ id: c.id, loc: c.loc }); setView("view"); };

  if (!ready) return null;
  if (!user) return <AuthScreen onAuth={setUser} />;
  const scope = sources.filter((s) => s.active && s.status === "ready").length;
  const show = (v: View) => (view === v ? "flex" : "hidden md:flex");

  return (
    <div className="flex h-full flex-col" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <nav className="flex gap-1 border-b border-line bg-panel p-2 md:hidden">
        {NAV.map(([v, n]) => (
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)}
            className={`flex-1 rounded-lg py-2 ${view === v ? "bg-soft font-semibold" : "text-muted"}`}>{n}</button>
        ))}
      </nav>
      <div className="grid min-h-0 flex-1 md:grid-cols-[280px_minmax(0,1fr)_400px]">
        <div className={`${show("src")} min-h-0 flex-col [&>*]:flex-1`}>
          <Sidebar sources={sources} user={user} onSettings={() => setSettings(true)}
            onToggle={(id) => upd(id, (s) => ({ ...s, active: !s.active }))}
            onOpen={(id) => { setOpen({ id, loc: {} }); setView("view"); }}
            onRetry={(id) => upd(id, (s) => ({ ...s, status: "processing", progress: 0 }))} />
        </div>
        <div className={`${show("chat")} min-h-0 flex-col [&>*]:flex-1`}><Chat msgs={msgs} scope={scope} onAsk={ask} onCite={openCite} /></div>
        <aside className={`${show("view")} min-h-0 flex-col overflow-auto bg-panel p-4 md:shadow-[-1px_0_0_var(--line)]`}>
          <Viewer source={sources.find((s) => s.id === open?.id)} loc={open?.loc} />
        </aside>
      </div>
      <Settings open={settings} onClose={() => setSettings(false)} user={user} prefs={prefs} onPrefs={setPrefs}
        onName={(name) => setUser({ ...user, name })}
        onLogout={() => { setSettings(false); setUser(null); }} />
    </div>
  );
}