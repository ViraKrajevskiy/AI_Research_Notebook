"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { KINDS } from "@/lib/mock";
import type { ArtKind, Artifact } from "@/lib/types";
import { Icon } from "./ui";

type Props = { arts: Artifact[]; scope: number; onMake: (k: ArtKind) => void; onVoice: () => void };

function Quiz({ a }: { a: Artifact }) {
  const s = useI18n().t.studio;
  const [pick, setPick] = useState<Record<number, number>>({});
  return (
    <div className="space-y-4">
      {a.quiz?.map((q, i) => (
        <fieldset key={i} className="rounded-xl border border-line p-3">
          <legend className="px-1 font-medium">{q.q}</legend>
          {q.opts.map((o, j) => (
            <label key={j} className="flex items-center gap-2 py-1">
              <input type="radio" className="h-4 w-4 flex-none cursor-pointer accent-[var(--accent)]" name={`q${a.id}-${i}`} disabled={pick[i] !== undefined} onChange={() => setPick({ ...pick, [i]: j })} />{o}
            </label>
          ))}
          {pick[i] !== undefined && (
            <p className={`mt-2 text-[13px] ${pick[i] === q.ok ? "text-accent" : "text-warn"}`}>{pick[i] === q.ok ? s.right : s.wrong}{q.why}</p>
          )}
        </fieldset>
      ))}
    </div>
  );
}

function Audio({ a, onVoice }: { a: Artifact; onVoice: () => void }) {
  const s = useI18n().t.studio;
  const [cur, setCur] = useState(-1);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!play) return;
    const i = setInterval(() => setCur((c) => {
      if (c + 1 >= a.lines.length) { setPlay(false); return -1; }
      return c + 1;
    }), 2500);
    return () => clearInterval(i);
  }, [play, a.lines.length]);
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => { if (!play && cur < 0) setCur(0); setPlay(!play); }}><Icon n={play ? "pause" : "play"} size={14} />{play ? s.pause : s.showDialog}</button>
        <button className="btn" onClick={() => { setPlay(false); onVoice(); }}>{s.interrupt}</button>
      </div>
      {a.lines.map((l, i) => (
        <p key={i} className={`mb-1 rounded-lg p-2.5 font-serif ${i === cur ? "bg-mark text-mark-ink" : ""}`}>
          <span className="block font-sans text-[11px] text-muted">{l.sp && l.sp.length === 1 ? `${s.host} ${l.sp}` : l.sp}</span>{l.t}
        </p>
      ))}
    </div>
  );
}

export default function Studio({ arts, scope, onMake, onVoice }: Props) {
  const { t, f } = useI18n();
  const s = t.studio;
  const [open, setOpen] = useState<number | null>(null);
  const a = arts.find((x) => x.id === open);
  if (a && a.status === "ready") return (
    <div>
      <button className="btn btn-ghost btn-sm mb-3 -ml-2" onClick={() => setOpen(null)}><Icon n="back" size={14} />{s.back}</button>
      <h3 className="mb-1 font-display text-[19px] font-semibold">{s.kinds[a.kind] ?? a.title}</h3>
      <p className="mb-3 text-xs text-muted">{s.demoLabel}</p>
      {a.quiz ? <Quiz a={a} /> : a.kind === "audio" ? <Audio a={a} onVoice={onVoice} /> :
        a.lines.map((l, i) => <p key={i} className="mb-2 font-serif leading-relaxed" style={{ fontSize: "var(--read)" }}>{l.t}</p>)}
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
            <li key={x.id} className="rounded-xl border border-line bg-bg p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{s.kinds[x.kind] ?? x.title}</span>
                {x.status === "ready" ? <button className="btn btn-sm" onClick={() => setOpen(x.id)}>{s.open}</button> : <span className="text-xs text-muted">{f(s.generating, { p: x.progress })}</span>}
              </div>
              {x.status === "generating" && <div className="mt-2 h-1.5 overflow-hidden rounded bg-line"><i className="block h-full bg-accent transition-all" style={{ width: `${x.progress}%` }} /></div>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
