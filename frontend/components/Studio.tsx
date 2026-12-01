"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { KINDS } from "@/lib/config";
import type { ArtKind, Artifact } from "@/lib/types";
import { Icon } from "./ui";
import MarkdownContent from "./MarkdownContent";

type Props = { arts: Artifact[]; scope: number; onMake: (k: ArtKind) => void; onVoice: () => void; onLoadAudio: (id: string) => void; onDelete: (id: string) => Promise<boolean> };

function Quiz({ a }: { a: Artifact }) {
  const s = useI18n().t.studio;
  const [pick, setPick] = useState<Record<number, number>>({});
  return (
    <div className="space-y-4">
      {a.quiz?.map((q, i) => (
        <fieldset key={i} className="rounded-xl border border-line p-3">
          <legend className="px-1 font-medium"><MarkdownContent text={q.q} inline /></legend>
          {q.opts.map((o, j) => (
            <label key={j} className="flex items-center gap-2 py-1">
              <input type="radio" className="h-4 w-4 flex-none cursor-pointer accent-[var(--accent)]" name={`q${a.id}-${i}`} disabled={pick[i] !== undefined} onChange={() => setPick({ ...pick, [i]: j })} /><MarkdownContent text={o} inline />
            </label>
          ))}
          {pick[i] !== undefined && (
            <p className={`mt-2 text-[13px] ${pick[i] === q.ok ? "text-accent" : "text-warn"}`}>{pick[i] === q.ok ? s.right : s.wrong}<MarkdownContent text={q.why} inline /></p>
          )}
        </fieldset>
      ))}
    </div>
  );
}

function Audio({ a, onVoice }: { a: Artifact; onVoice: () => void }) {
  const s = useI18n().t.studio;
  const [position, setPosition] = useState(0);
  return (
    <div>
      {a.audioUrl ? <audio className="mb-3 w-full" controls src={a.audioUrl} onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)} /> : <p className="mb-3 text-sm text-muted">Аудиофайл ещё не загружен.</p>}
      <button className="btn mb-3" onClick={onVoice}>{s.interrupt}</button>
      {a.lines.map((l, i) => (
        <p key={i} className={`mb-1 rounded-lg p-2.5 font-serif transition-colors ${l.start_s !== undefined && position >= l.start_s && position < (l.end_s ?? 0) ? "bg-accent/10" : ""}`}>
          <span className="block font-sans text-[11px] text-muted">{l.sp && l.sp.length === 1 ? `${s.host} ${l.sp}` : l.sp}</span><MarkdownContent text={l.t} inline />
        </p>
      ))}
    </div>
  );
}

export default function Studio({ arts, scope, onMake, onVoice, onLoadAudio, onDelete }: Props) {
  const { t, f } = useI18n();
  const s = t.studio;
  const [open, setOpen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const a = arts.find((x) => x.id === open);
  const remove = async (artifact: Artifact) => {
    if (!window.confirm(s.deleteConfirm)) return;
    setDeleting(artifact.id);
    try {
      if (await onDelete(artifact.id)) setOpen(null);
    } finally {
      setDeleting(null);
    }
  };
  if (a && a.status === "ready") return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button className="btn btn-ghost btn-sm -ml-2" onClick={() => setOpen(null)}><Icon n="back" size={14} />{s.back}</button>
        <button className="btn btn-sm text-warn" disabled={deleting === a.id} onClick={() => void remove(a)}>{deleting === a.id ? s.deleting : s.delete}</button>
      </div>
      <h3 className="mb-1 font-display text-[19px] font-semibold">{s.kinds[a.kind] ?? a.title}</h3>
      <p className="mb-3 text-xs text-muted">{s.demoLabel}</p>
      {a.tokensUsed !== undefined && <p className="mb-3 text-xs text-muted">{f(s.tokens, { n: a.tokensUsed, mark: a.tokensEstimated ? "≈" : "" })}</p>}
      {a.kind === "quiz" ? a.quiz?.length ? <Quiz a={a} /> : <p role="status" className="text-sm text-muted">{s.emptyArtifact}</p> :
        a.kind === "audio" ? <Audio a={a} onVoice={onVoice} /> :
          a.lines.length ? a.lines.map((l, i) => <div key={i} className="mb-3 font-serif leading-relaxed" style={{ fontSize: "var(--read)" }}><MarkdownContent text={l.t} /></div>) :
            <p role="status" className="text-sm text-muted">{s.emptyArtifact}</p>}
    </div>
  );
  return (
    <div className="flex flex-col gap-4">
      <section>
        <h3 className="mb-2 text-[13px] font-semibold text-muted">{s.createHeading}</h3>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => <button key={k} className="chip h-9 px-3.5 font-medium disabled:pointer-events-none disabled:opacity-45" disabled={scope === 0} onClick={() => onMake(k)}>{s.kinds[k]}</button>)}
        </div>
        {scope === 0 && <p className="mt-2 text-xs text-warn">{s.needSource}</p>}
      </section>
      <section>
        <h3 className="mb-2 text-[13px] font-semibold text-muted">{s.created}</h3>
        {arts.length === 0 && <p className="text-muted">{s.none}</p>}
        <ul className="space-y-2">
          {arts.map((x) => (
            <li key={x.id} className="min-w-0 rounded-xl border border-line bg-bg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 font-medium">{s.kinds[x.kind] ?? x.title}</span>
                <div className="flex items-center gap-2">
                  {x.status === "ready" ? <button className="btn btn-sm" onClick={() => { setOpen(x.id); if (x.kind === "audio" && !x.audioUrl) onLoadAudio(x.id); }}>{s.open}</button> : x.status === "failed" ? <span role="alert" className="text-xs text-warn">{x.error ?? "Не удалось создать материал"}</span> : <span className="text-xs text-muted">{f(s.generating, { p: x.progress })}</span>}
                  <button className="btn btn-sm text-warn" aria-label={`${s.delete}: ${s.kinds[x.kind] ?? x.title}`} disabled={deleting === x.id} onClick={() => void remove(x)}>{deleting === x.id ? s.deleting : s.delete}</button>
                </div>
              </div>
              {x.tokensUsed !== undefined && x.status === "ready" && <p className="mt-1 text-xs text-muted">{f(s.tokens, { n: x.tokensUsed, mark: x.tokensEstimated ? "≈" : "" })}</p>}
              {x.status === "generating" && <div className="mt-2 h-1.5 overflow-hidden rounded bg-line"><i className="block h-full bg-accent transition-all" style={{ width: `${x.progress}%` }} /></div>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
