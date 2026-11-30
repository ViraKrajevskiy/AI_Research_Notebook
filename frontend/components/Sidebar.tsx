"use client";
import { useRef, useState } from "react";
import { ACCEPT, MAX_MB, checkFile, type FileError } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import type { Notebook, Source, User } from "@/lib/types";
import { Logo } from "./AuthScreen";
import { Icon } from "./ui";

type Props = {
  notebooks: Notebook[]; nb: number; sources: Source[]; user: User;
  onNb: (id: number) => void; onNewNb: (title: string) => void; onFiles: (f: File[]) => void;
  onToggle: (id: number) => void; onOpen: (id: number) => void; onRetry: (id: number) => void; onCancel: (id: number) => void; onDelete: (id: number) => void; onSettings: () => void;
};

export default function Sidebar({ notebooks, nb, sources, user, onNb, onNewNb, onFiles, onToggle, onOpen, onRetry, onCancel, onDelete, onSettings }: Props) {
  const { t, f } = useI18n();
  const s0 = t.sidebar;
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [errs, setErrs] = useState<FileError[]>([]);
  const [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const n = sources.filter((s) => s.active && s.status === "ready").length;
  const ini = user.name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const take = (list: FileList | null) => {
    const all = Array.from(list ?? []);
    setErrs(all.map(checkFile).filter((e): e is FileError => !!e));
    const ok = all.filter((f) => !checkFile(f));
    if (ok.length) onFiles(ok);
    if (file.current) file.current.value = "";
  };
  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim()) { onNewNb(title.trim()); setTitle(""); setAdding(false); }
  };

  return (
    <aside className="flex min-h-0 flex-col border-r border-line bg-side text-ink">
      <div className="flex items-center gap-2.5 px-4 pb-1.5 pt-[18px] font-semibold"><Logo /> Research Notebook</div>

      <div className="border-b border-line px-4 pb-3 pt-2">
        <label className="mb-1 block text-xs text-muted" htmlFor="nb">{s0.projectNotebook}</label>
        <div className="flex gap-2">
          <select id="nb" value={nb || ""} onChange={(e) => onNb(Number(e.target.value))} className="select min-w-0 flex-1">
            {notebooks.map((b) => <option key={b.id} value={b.id} className="bg-panel text-ink">{b.title}</option>)}
          </select>
          <button onClick={() => setAdding(!adding)} aria-expanded={adding} aria-label={s0.newNotebook} title={s0.newNotebook} className="btn w-9 px-0"><Icon n={adding ? "close" : "plus"} /></button>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{s0.projectHelp}</p>
        {adding && (
          <form onSubmit={create} className="mt-2 flex gap-2">
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={s0.notebookName} aria-label={s0.notebookName}
              className="input min-w-0 flex-1 py-1.5" />
            <button className="btn btn-primary">{s0.create}</button>
          </form>
        )}
        <p className="mt-2 text-xs text-muted">{f(s0.active, { n, total: sources.length })}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">{s0.activeHelp}</p>
      </div>

      <div className={`min-h-0 flex-1 space-y-2 overflow-auto p-3 ${drag ? "bg-soft" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files); }}>
        <input ref={file} type="file" multiple accept={ACCEPT} hidden onChange={(e) => take(e.target.files)} />
        <button onClick={() => file.current?.click()} className="group flex w-full items-start gap-3 rounded-xl border border-dashed border-muted px-3 py-3 text-left transition-colors hover:border-accent hover:bg-soft">
          <span className="mt-0.5 text-muted group-hover:text-accent"><Icon n="upload" /></span>
          <span><span className="block font-medium">{s0.addFiles}</span>
          <span className="text-xs text-muted">{f(s0.dropHint, { mb: MAX_MB })}</span></span>
        </button>
        {errs.length > 0 && <ul role="alert" className="space-y-1 text-xs text-warn">{errs.map((e) => <li key={e.k + e.name}>{f(s0[e.k], { name: e.name, ext: e.ext, mb: e.mb })}</li>)}</ul>}
        {sources.length === 0 && <p className="px-1 pt-2 text-xs text-muted">{s0.empty}</p>}
        {sources.map((s) => (
          <div key={s.id} className={`rounded-xl border border-line bg-panel p-2.5 ${s.active ? "" : "opacity-60"}`}>
            <div className="flex items-start gap-2">
              <input type="checkbox" className="check mt-0.5" checked={s.active} disabled={s.status !== "ready"}
                onChange={() => onToggle(s.id)} aria-label={f(s0.useInAnswers, { title: s.title })} />
              <span className="min-w-0 flex-1 break-words font-medium">{s.title}</span>
              <span className="rounded-full bg-soft px-2 py-px text-[11px] text-muted">{s.kind}</span>
            </div>
            {s.status === "ready" && (
              <div className="mt-2 flex items-center gap-1 text-xs text-muted">
                <span className="mr-auto">{s0.ready}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => onOpen(s.id)}><Icon n="eye" size={14} />{t.common.open}</button>
                <button className="icon-btn" title={s0.reindex} aria-label={s0.reindex} onClick={() => onRetry(s.id)}><Icon n="retry" size={14} /></button>
                <button className="btn btn-ghost btn-danger btn-sm w-7 px-0" onClick={() => onDelete(s.id)} aria-label={f(s0.deleteAria, { title: s.title })} title={t.common.delete}><Icon n="trash" size={14} /></button></div>
            )}
            {s.status === "queued" && <div className="mt-1.5 flex items-center gap-2 text-xs text-muted"><span className="mr-auto">{s0.queued}</span><button className="btn btn-sm" onClick={() => onCancel(s.id)}>{s0.stop}</button><button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div>}
            {s.status === "processing" && (<>
              <p className="mt-1.5 text-xs text-muted">{s.progress ? f(s0.processing, { p: s.progress }) : s0.processingState}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-line"><i className="block h-full bg-accent transition-all" style={{ width: `${s.progress}%` }} /></div>
              <div className="mt-2 flex gap-2"><button className="btn btn-sm" onClick={() => onCancel(s.id)}>{s0.stop}</button><button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div>
            </>)}
            {s.status === "cancelled" && <div className="mt-1.5 flex items-center gap-2 text-xs text-muted"><span className="mr-auto">{s0.cancelled}</span><button className="btn btn-sm" onClick={() => onRetry(s.id)}><Icon n="retry" size={14} />{s0.retry}</button><button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div>}
            {s.status === "failed" && (
              <div className="mt-1.5 text-xs text-warn">{s.reasonKey ? s0.reasons[s.reasonKey] : s.reason}
                <div className="mt-1.5 flex gap-1">
                  <button className="btn btn-sm" onClick={() => onRetry(s.id)}><Icon n="retry" size={14} />{s0.retry}</button>
                  <button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div></div>
            )}
          </div>
        ))}
      </div>
      <button onClick={onSettings} aria-label={s0.profileSettings} className="flex items-center gap-2.5 border-t border-line px-4 py-3 text-left transition-colors hover:bg-soft">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink">{ini}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
        <span className="text-muted"><Icon n="gear" size={16} /></span>
      </button>
    </aside>
  );
}
