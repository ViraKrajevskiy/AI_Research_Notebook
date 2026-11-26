"use client";
import { useEffect, useRef, useState } from "react";
import type { Loc, Source } from "@/lib/types";

const fmt = (s: number) => {
  s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), c = s % 60;
  return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(c).padStart(2, "0")}`;
};

export default function Viewer({ source, loc }: { source?: Source; loc?: Loc }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const hl = useRef<HTMLElement | null>(null);
  useEffect(() => { setT(loc?.t ?? 0); setPlaying(false); }, [source?.id, loc?.t]);
  useEffect(() => {
    if (!playing || !source?.dur) return;
    const i = setInterval(() => setT((x) => Math.min(source.dur!, x + 1)), 1000);
    return () => clearInterval(i);
  }, [playing, source]);
  const cur = source?.lines?.filter((l) => l.t <= t).at(-1)?.t;
  useEffect(() => { hl.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [source?.id, loc?.p, cur]);

  if (!source) return (
    <div className="flex flex-col items-center gap-3 px-3 py-14 text-center text-muted">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden>
        <rect x="10" y="6" width="30" height="40" rx="6" fill="var(--soft)" stroke="var(--accent)" strokeWidth="2" />
        <rect x="16" y="16" width="18" height="6" rx="2" fill="var(--mark)" />
        <path d="M16 28h18M16 34h12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="max-w-[230px]">Нажмите на цитату в ответе. Источник откроется на нужном месте.</p>
    </div>
  );

  return (
    <div>
      <h2 className="mb-4 border-b border-line pb-3.5 font-display text-[19px] font-semibold leading-snug">{source.title}</h2>
      {source.lines ? (<>
        <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-bg p-2.5">
          <button className="btn" onClick={() => setPlaying(!playing)}>{playing ? "Пауза" : "Играть"}</button>
          <div className="relative h-2.5 flex-1 cursor-pointer rounded bg-line" role="slider" aria-label="Позиция" aria-valuenow={Math.floor(t)}
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setT(((e.clientX - r.left) / r.width) * source.dur!); }}>
            <i className="absolute inset-y-0 left-0 rounded bg-accent" style={{ width: `${(t / source.dur!) * 100}%` }} />
          </div>
          <span className="text-xs text-muted">{fmt(t)} / {fmt(source.dur!)}</span>
        </div>
        {source.lines.map((l) => (
          <div key={l.t} ref={(el) => { if (l.t === cur) hl.current = el; }} onClick={() => setT(l.t)}
            style={{ fontSize: "calc(var(--read) - 1px)" }}
            className={`mb-1 flex cursor-pointer gap-2.5 rounded-lg p-2.5 font-serif ${l.t === cur ? "bg-mark text-mark-ink shadow-[0_0_0_4px_color-mix(in_srgb,var(--mark)_45%,transparent)]" : ""}`}>
            <time className="w-[46px] flex-none pt-0.5 font-sans text-xs opacity-70">{fmt(l.t)}</time><span>{l.s}</span>
          </div>
        ))}
      </>) : source.paras?.map((p, i) => (
        <p key={i} ref={(el) => { if (i === loc?.p) hl.current = el; }} style={{ fontSize: "var(--read)" }}
          className={`mb-3 rounded-md px-2.5 py-2 font-serif leading-[1.65] ${i === loc?.p ? "bg-mark text-mark-ink shadow-[0_0_0_5px_color-mix(in_srgb,var(--mark)_45%,transparent)]" : ""}`}>
          <span className="block font-sans text-[11px] text-muted">{source.kind === "md" ? "Раздел" : "Страница"} {p.pg}</span>{p.t}
        </p>
      ))}
    </div>
  );
}
