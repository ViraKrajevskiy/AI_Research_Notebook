"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { localMedia } from "@/lib/media";
import type { Cite, Loc, Source } from "@/lib/types";
import { Icon } from "./ui";

const fmt = (s: number) => {
  s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), c = s % 60;
  return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(c).padStart(2, "0")}`;
};

export default function Viewer({ source, loc, onClip, onSaveSource }: { source?: Source; loc?: Loc; onClip?: (text: string, cite: Cite) => void; onSaveSource?: (source: Source) => void }) {
  const v = useI18n().t.viewer;
  const [t, setT] = useState(0);
  const [sel, setSel] = useState<{ text: string; loc: Loc; id: number } | null>(null);
  const [url, setUrl] = useState("");
  const media = useRef<HTMLMediaElement | null>(null);
  const mediaKey = source?.mediaKey;
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    setUrl("");
    if (mediaKey) void localMedia(mediaKey).then((blob) => {
      if (!blob || cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => {});
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [mediaKey]);
  const seek = (time: number) => {
    if (media.current && media.current.readyState) media.current.currentTime = time;
    setT(time);
  };
  const [at, setAt] = useState<Loc | undefined>(loc);
  useEffect(() => setAt(loc), [loc, source?.id]);
  const [playing, setPlaying] = useState(false);
  const hl = useRef<HTMLElement | null>(null);
  useEffect(() => { seek(loc?.t ?? 0); setPlaying(false); }, [source?.id, loc?.t]);
  useEffect(() => {
    if (!playing || !source?.dur || mediaKey) return;
    const i = setInterval(() => setT((x) => Math.min(source.dur!, x + 1)), 1000);
    return () => clearInterval(i);
  }, [playing, source, mediaKey]);
  const cur = source?.lines?.filter((l) => l.t <= t).at(-1)?.t;
  useEffect(() => { hl.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [source?.id, at?.p, cur]);

  if (!source) return (
    <div className="flex flex-col items-center gap-3 px-3 py-14 text-center text-muted">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden>
        <rect x="10" y="6" width="30" height="40" rx="6" fill="var(--soft)" stroke="var(--accent)" strokeWidth="2" />
        <rect x="16" y="16" width="18" height="6" rx="2" fill="var(--mark)" />
        <path d="M16 28h18M16 34h12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="max-w-[230px]">{v.empty}</p>
    </div>
  );

  return (
    <div onMouseUp={() => {
      const selection = window.getSelection();
      const text = selection?.toString().trim();
      const node = selection?.anchorNode;
      const block = node?.parentElement?.closest<HTMLElement>("[data-paragraph], [data-time]");
      if (!text || !block) return;
      setSel({ text, id: source.id, loc: block.dataset.paragraph === undefined ? { t: Number(block.dataset.time) } : { p: Number(block.dataset.paragraph) } });
    }}>
      {sel?.id === source.id && onClip && <button className="btn btn-primary btn-sm mb-3" onClick={() => { onClip(sel.text, { n: 1, id: source.id, tip: source.title, quote: sel.text, loc: sel.loc }); setSel(null); window.getSelection()?.removeAllRanges(); }}>{v.clip}</button>}
      <div className="mb-4 flex min-w-0 items-start gap-2 border-b border-line pb-3.5">
        <h2 className="min-w-0 flex-1 break-words font-display text-[19px] font-semibold leading-snug">{source.title}</h2>
        {onSaveSource && <button type="button" className="btn btn-sm shrink-0" onClick={() => onSaveSource(source)}><Icon n="note" size={14} />{v.saveSource}</button>}
      </div>
      <details className="mb-3 rounded-xl border border-line bg-bg p-2.5">
        <summary className="cursor-pointer select-none text-[13px] font-medium">{v.structure}</summary>
        <ul className="mt-2 space-y-1 text-[13px]">
          {source.lines
            ? source.lines.map((l) => <li key={l.t}><button className="rounded text-left text-accent hover:underline" onClick={() => seek(l.t)}>{fmt(l.t)} {l.s.slice(0, 48)}…</button></li>)
            : source.paras?.map((p, i) => <li key={i}><button className="rounded text-left text-accent hover:underline" onClick={() => setAt({ p: i })}>{source.kind === "md" ? v.section : v.pageShort} {p.pg}: {p.t.slice(0, 48)}…</button></li>)}
        </ul>
      </details>
      {!source.lines?.length && !source.paras?.length ? <p className="rounded-xl border border-dashed border-line p-4 text-sm leading-relaxed text-muted">{v.emptyContent}</p> : source.lines ? (<>
        {mediaKey ? (url ? (/\.(mp4|webm)$/i.test(source.title) ? <video className="mb-3 w-full" controls src={url} ref={(node) => { media.current = node; }} onLoadedMetadata={() => seek(loc?.t ?? 0)} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} /> : <audio className="mb-3 w-full" controls src={url} ref={(node) => { media.current = node; }} onLoadedMetadata={() => seek(loc?.t ?? 0)} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />) : <p className="mb-3 text-sm text-muted">{v.unavailable}</p>) : <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-bg p-2.5">
          <button className="icon-btn icon-btn-solid rounded-full" onClick={() => setPlaying(!playing)} aria-label={playing ? v.pause : v.play}><Icon n={playing ? "pause" : "play"} size={16} /></button>
          <div className="relative h-2.5 flex-1 cursor-pointer rounded bg-line" role="slider" aria-label={v.position} aria-valuenow={Math.floor(t)}
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setT(((e.clientX - r.left) / r.width) * source.dur!); }}>
            <i className="absolute inset-y-0 left-0 rounded bg-accent" style={{ width: `${(t / source.dur!) * 100}%` }} />
          </div>
          <span className="text-xs text-muted">{fmt(t)} / {fmt(source.dur!)}</span>
        </div>}
        {source.lines.map((l) => (
          <div key={l.t} data-time={l.t} ref={(el) => { if (l.t === cur) hl.current = el; }} onClick={() => seek(l.t)}
            style={{ fontSize: "calc(var(--read) - 1px)" }}
            className={`mb-1 flex cursor-pointer gap-2.5 rounded-lg p-2.5 font-serif ${l.t === cur ? "bg-mark text-mark-ink " : ""}`}>
            <time className="w-[46px] flex-none pt-0.5 font-sans text-xs opacity-70">{fmt(l.t)}</time><span>{l.s}</span>
          </div>
        ))}
      </>) : source.paras?.map((p, i) => (
        <p key={i} data-paragraph={i} ref={(el) => { if (i === at?.p) hl.current = el; }} style={{ fontSize: "var(--read)" }}
          className={`mb-3 rounded-md px-2.5 py-2 font-serif leading-[1.65] ${i === at?.p ? "bg-mark text-mark-ink " : ""}`}>
          <span className="block font-sans text-[11px] text-muted">{source.kind === "md" ? v.section : v.page} {p.pg}</span>{p.t}
        </p>
      ))}
    </div>
  );
}
