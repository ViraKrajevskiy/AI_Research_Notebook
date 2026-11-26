"use client";
import { useEffect, useRef, useState } from "react";
import type { Cite, Msg } from "@/lib/types";

const SUGG = ["Чем Raft отличается от Paxos?", "Как выбирается лидер?", "Как работает блокчейн?"];
type Props = { msgs: Msg[]; scope: number; onAsk: (q: string) => void; onCite: (c: Cite) => void };

export default function Chat({ msgs, scope, onAsk, onCite }: Props) {
  const [q, setQ] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [msgs]);
  const send = (t: string) => { const s = t.trim(); if (s) { onAsk(s); setQ(""); } };

  return (
    <main className="flex min-h-0 flex-col">
      <header className="px-5 pb-1 pt-6 md:px-8">
        <h1 className="font-display text-[22px] font-semibold tracking-tight md:text-[26px]">Distributed Systems Midterm</h1>
        <p className="text-[13px] text-muted">Ответы строятся по {scope} активным источникам</p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-5 py-4 md:px-8" aria-live="polite">
        {msgs.map((m, i) => m.role === "q" ? (
          <div key={i} className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-accent px-4 py-2.5 text-accent-ink shadow">{m.parts.join("")}</div>
        ) : (
          <article key={i} style={{ fontSize: "var(--read)" }} className="relative max-w-[780px] rounded-2xl bg-panel py-4 pl-14 pr-5 font-serif leading-relaxed shadow md:pl-[66px]">
            <span className="absolute left-4 top-4 grid h-[30px] w-[30px] place-items-center rounded-[10px] bg-gradient-to-br from-g1 to-g2 font-sans text-xs font-bold text-on-g md:left-5">AI</span>
            <p className="whitespace-pre-line">
              {m.parts.map((p, j) => typeof p === "string" ? p : (
                <button key={j} title={p.tip} onClick={() => onCite(p)}
                  className="mx-0.5 h-[22px] min-w-[22px] -translate-y-px rounded-full bg-mark px-1.5 align-middle font-sans text-[11px] font-semibold text-mark-ink transition hover:shadow-md">{p.n}</button>
              ))}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 font-sans text-xs">
              {m.badges?.map((b) => (
                <span key={b.t} className="flex items-center gap-1.5 rounded-full bg-soft px-2.5 py-0.5 text-ink">
                  <i className={`h-1.5 w-1.5 rounded-full ${b.w ? "bg-warn" : "bg-accent"}`} />{b.t}
                </span>
              ))}
            </div>
          </article>
        ))}
        <div ref={end} />
      </div>
      <div className="flex flex-col gap-2 px-5 pb-5 pt-1.5 md:px-8">
        <div className="flex flex-wrap gap-2">
          {SUGG.map((s) => (
            <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-panel px-3 py-1.5 text-[13px] text-muted transition hover:border-accent hover:bg-soft hover:text-ink">{s}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex gap-2 rounded-[18px] border border-line bg-panel p-1.5 shadow focus-within:border-accent">
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Вопрос" placeholder="Спросите по выбранным источникам"
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 outline-none" autoComplete="off" />
          <button className="btn btn-primary rounded-xl">Спросить</button>
        </form>
      </div>
    </main>
  );
}
