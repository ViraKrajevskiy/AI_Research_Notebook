"use client";
import { useEffect, useRef, useState } from "react";
import { ACCEPT, MAX_MB, checkFile, type FileError } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import type { Notebook, Source, User } from "@/lib/types";
import { Logo } from "./AuthScreen";
import { Icon } from "./ui";
import SelectMenu from "./SelectMenu";

type Props = {
  notebooks: Notebook[]; nb: number; sources: Source[]; user: User;
  onNb: (id: number) => void; onNewNb: (title: string) => void; onFiles: (f: File[]) => void;
  onToggle: (id: number) => void; onFavorite: (id: number) => void; onOpen: (id: number) => void; onRetry: (id: number) => void; onCancel: (id: number) => void; onDelete: (id: number) => void; onSettings: () => void;
};

export default function Sidebar({ notebooks, nb, sources, user, onNb, onNewNb, onFiles, onToggle, onFavorite, onOpen, onRetry, onCancel, onDelete, onSettings }: Props) {
  const { t, f } = useI18n();
  const s0 = t.sidebar;
  const [adding, setAdding] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [title, setTitle] = useState("");
  const [errs, setErrs] = useState<FileError[]>([]);
  const [drag, setDrag] = useState(false);
  const [recordState, setRecordState] = useState<"idle" | "recording" | "paused" | "preview">("idle");
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState("");
  const [recordingFile, setRecordingFile] = useState<File | null>(null);
  const [recordingUrl, setRecordingUrl] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const discardRecording = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const n = sources.filter((s) => s.active && s.status === "ready").length;
  const favoriteCount = sources.filter((s) => s.favorite).length;
  const visibleSources = favoritesOnly ? sources.filter((s) => s.favorite) : sources;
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
  useEffect(() => {
    if (recordState !== "recording") return;
    const timer = window.setInterval(() => setRecordSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recordState]);
  useEffect(() => {
    if (!recordingFile) { setRecordingUrl(""); return; }
    const url = URL.createObjectURL(recordingFile);
    setRecordingUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recordingFile]);
  useEffect(() => () => {
    if (recorder.current?.state !== "inactive") recorder.current?.stop();
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);
  const startRecording = async () => {
    setRecordError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setRecordError(s0.recorderUnsupported); return;
    }
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = input;
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const instance = new MediaRecorder(input, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      discardRecording.current = false;
      instance.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      instance.onstop = () => {
        input.getTracks().forEach((track) => track.stop());
        stream.current = null;
        if (!discardRecording.current && chunks.current.length) {
          const blob = new Blob(chunks.current, { type: instance.mimeType || "audio/webm" });
          const ext = blob.type.includes("mp4") ? "m4a" : "webm";
          setRecordingFile(new File([blob], `recording-${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`, { type: blob.type }));
          setRecordState("preview");
        } else {
          setRecordState("idle");
        }
        recorder.current = null;
      };
      recorder.current = instance;
      instance.start(1000);
      setRecordSeconds(0);
      setRecordState("recording");
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setRecordError(s0.microphoneDenied);
    }
  };
  const finishRecording = () => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };
  const discardPreview = () => { setRecordingFile(null); setRecordSeconds(0); setRecordState("idle"); setRecordError(""); };
  const uploadRecording = () => {
    if (!recordingFile) return;
    const error = checkFile(recordingFile);
    if (error) { setErrs([error]); return; }
    onFiles([recordingFile]);
    discardPreview();
  };
  const formatDuration = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;

  return (
    <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-line bg-side text-ink">
      <div className="flex items-center gap-2.5 px-4 pb-1.5 pt-4 font-semibold"><Logo /> <span className="truncate">Research Notebook</span></div>

      <div className="border-b border-line px-4 pb-3 pt-2">
        <label className="mb-1 block text-xs text-muted" htmlFor="nb">{s0.projectNotebook}</label>
        <div className="flex gap-2">
          <SelectMenu value={String(nb || "")} onChange={(id) => onNb(Number(id))} ariaLabel={s0.projectNotebook}
            className="min-w-0 flex-1" options={notebooks.map((b) => ({ value: String(b.id), label: b.title }))} />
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

      <div className={`min-h-0 min-w-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 ${drag ? "bg-soft" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files); }}>
        <input ref={file} type="file" multiple accept={ACCEPT} hidden onChange={(e) => take(e.target.files)} />
        <button onClick={() => file.current?.click()} className="group flex w-full items-start gap-3 rounded-xl border border-dashed border-muted px-3 py-3 text-left transition-colors hover:border-accent hover:bg-soft">
          <span className="mt-0.5 text-muted group-hover:text-accent"><Icon n="upload" /></span>
          <span><span className="block font-medium">{s0.addFiles}</span>
          <span className="text-xs text-muted">{f(s0.dropHint, { mb: MAX_MB })}</span></span>
        </button>
        <section className="rounded-xl border border-line bg-panel p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{s0.recordAudio}</span>
            {(recordState === "recording" || recordState === "paused") && <span className="flex items-center gap-1.5 font-mono text-xs text-muted" aria-live="polite">
              <i className={`h-2 w-2 rounded-full ${recordState === "recording" ? "animate-pulse bg-warn" : "bg-muted"}`} />{formatDuration(recordSeconds)}
            </span>}
          </div>
          {recordState === "idle" && <button type="button" onClick={() => void startRecording()} className="btn mt-2 w-full justify-center">
            <Icon n="mic" size={16} />{s0.startRecording}
          </button>}
          {(recordState === "recording" || recordState === "paused") && <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => {
              const active = recorder.current;
              if (!active) return;
              if (active.state === "recording") { active.pause(); setRecordState("paused"); }
              else if (active.state === "paused") { active.resume(); setRecordState("recording"); }
            }} className="btn min-w-0 flex-1 justify-center">
              <Icon n={recordState === "recording" ? "pause" : "play"} size={15} />{recordState === "recording" ? s0.pauseRecording : s0.resumeRecording}
            </button>
            <button type="button" onClick={finishRecording} className="btn btn-primary min-w-0 flex-1 justify-center">{s0.finishRecording}</button>
          </div>}
          {recordState === "preview" && recordingUrl && <>
            <audio className="mt-2 w-full" controls preload="metadata" src={recordingUrl}>{s0.recorderUnsupported}</audio>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={discardPreview} className="btn min-w-0 flex-1 justify-center">{s0.discardRecording}</button>
              <button type="button" onClick={uploadRecording} className="btn btn-primary min-w-0 flex-1 justify-center">{s0.uploadRecording}</button>
            </div>
          </>}
          {recordError && <p className="mt-2 text-xs text-warn" role="alert">{recordError}</p>}
        </section>
        {errs.length > 0 && <ul role="alert" className="space-y-1 text-xs text-warn">{errs.map((e) => <li key={e.k + e.name}>{f(s0[e.k], { name: e.name, ext: e.ext, mb: e.mb })}</li>)}</ul>}
        {sources.length > 0 && <div className="flex gap-1.5" role="group" aria-label={s0.sourceFilter}>
          <button type="button" aria-pressed={!favoritesOnly} onClick={() => setFavoritesOnly(false)} className={`btn btn-sm flex-1 justify-center ${!favoritesOnly ? "border-accent bg-soft" : ""}`}>{s0.allSources} · {sources.length}</button>
          <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(true)} className={`btn btn-sm flex-1 justify-center ${favoritesOnly ? "border-accent bg-soft" : ""}`}><Icon n="starFilled" size={13} />{s0.favorites} · {favoriteCount}</button>
        </div>}
        {sources.length === 0 && <p className="px-1 pt-2 text-xs text-muted">{s0.empty}</p>}
        {favoritesOnly && favoriteCount === 0 && <p className="px-1 pt-2 text-xs text-muted">{s0.noFavorites}</p>}
        {visibleSources.map((s) => (
          <div key={s.id} className={`min-w-0 rounded-xl border border-line bg-panel p-2.5 shadow-sm ${s.active ? "" : "opacity-60"}`}>
            <div className="flex items-start gap-2">
              <input type="checkbox" className="check mt-0.5" checked={s.active} disabled={s.status !== "ready"}
                onChange={() => onToggle(s.id)} aria-label={f(s0.useInAnswers, { title: s.title })} />
              <span className="min-w-0 flex-1 break-words font-medium leading-snug">{s.title}</span>
              <button type="button" onClick={() => onFavorite(s.id)} className={`icon-btn h-7 w-7 shrink-0 ${s.favorite ? "text-accent" : "text-muted"}`} aria-pressed={!!s.favorite} aria-label={f(s.favorite ? s0.removeFavorite : s0.addFavorite, { title: s.title })} title={f(s.favorite ? s0.removeFavorite : s0.addFavorite, { title: s.title })}>
                <Icon n={s.favorite ? "starFilled" : "star"} size={16} />
              </button>
              <span className="shrink-0 rounded-full bg-soft px-2 py-px text-[11px] text-muted">{s.kind}</span>
            </div>
            {s.status === "ready" && (
              <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted">
                <span className="mr-auto">{s0.ready}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => onOpen(s.id)}><Icon n="eye" size={14} />{t.common.open}</button>
                <button className="icon-btn h-7 w-7" title={s0.reindex} aria-label={s0.reindex} onClick={() => onRetry(s.id)}><Icon n="retry" size={14} /></button>
                <button className="btn btn-ghost btn-danger btn-sm w-7 px-0" onClick={() => onDelete(s.id)} aria-label={f(s0.deleteAria, { title: s.title })} title={t.common.delete}><Icon n="trash" size={14} /></button></div>
            )}
            {s.status === "queued" && <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted"><span className="mr-auto">{s0.queued}</span><button className="btn btn-sm" onClick={() => onCancel(s.id)}>{s0.stop}</button><button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div>}
            {s.status === "processing" && (<>
              <p className="mt-1.5 text-xs text-muted">{s.progress ? f(s0.processing, { p: s.progress }) : s0.processingState}</p>
              <div className={`mt-2 h-1.5 overflow-hidden rounded bg-line ${s.progress ? "" : "progress-indeterminate"}`}><i className="block h-full bg-accent transition-all" style={s.progress ? { width: `${s.progress}%` } : undefined} /></div>
              <div className="mt-2 flex flex-wrap gap-2"><button className="btn btn-sm" onClick={() => onCancel(s.id)}>{s0.stop}</button><button className="btn btn-ghost btn-danger btn-sm" onClick={() => onDelete(s.id)}>{t.common.delete}</button></div>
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
