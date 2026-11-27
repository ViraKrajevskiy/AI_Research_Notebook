"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Msg } from "@/lib/types";
import { Icon } from "./ui";

type St = "idle" | "listening" | "thinking" | "speaking";
const QS = ["Как выбирается лидер?", "Чем Raft отличается от Paxos?"];
const plain = (m: Msg) => m.parts.map((p) => (typeof p === "string" ? p : "")).join("").replace(/\s+/g, " ").trim();

/** Демо-имитация. Позже: WebSocket, VAD, потоковый STT/TTS и barge-in по сигналу сервера. */
export default function Voice({ onTurn, onClose }: { onTurn: (q: string) => Msg; onClose: () => void }) {
  const { t } = useI18n();
  const v = t.voice;
  const [st, setSt] = useState<St>("idle");
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const timers = useRef<number[]>([]);
  const turn = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const attempt = useRef(0);
  const [error, setError] = useState<"" | "mic">("");
  const clear = () => {
    attempt.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  useEffect(() => clear, []);
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)); };

  const press = async () => {
    clear();
    setError("");
    const current = attempt.current;
    let input: MediaStream;
    try {
      input = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (current === attempt.current) {
        setSt("idle");
        setError("mic");
      }
      return;
    }
    if (current !== attempt.current) {
      input.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.current = input;
    if (st === "speaking" || st === "thinking") setA("");   // barge-in: ответ обрывается, начинается новый вопрос
    const question = QS[turn.current++ % QS.length];
    setSt("listening"); setQ("");
    later(() => {
      input.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setQ(question);
      setSt("thinking");
    }, 1800);
    later(() => { { const m = onTurn(question); setA(m.note ? t.chat.notes[m.note] : plain(m)); } setSt("speaking"); }, 2700);
    later(() => setSt("idle"), 2700 + 6000);
  };

  return (
    <div className="flex flex-col gap-2 px-5 pb-5 pt-1.5 md:px-8">
      <div className="rounded-2xl border border-line bg-panel p-4" aria-live="polite">
        <p className="text-xs text-muted">{v.hint}</p>
        {error && <p role="alert" className="mt-2 text-sm text-warn">{v.micError}</p>}
        {q && <p className="mt-2 font-medium">{v.you}: {q}</p>}
        {a && st !== "listening" && <p className="mt-1 font-serif leading-relaxed">{a}</p>}
        <div className="mt-3 flex items-center gap-3">
          <button onClick={press} className={`btn btn-primary ${st === "listening" ? "animate-pulse" : ""}`}><Icon n="mic" size={16} />{st === "speaking" ? v.interrupt : v.speak}</button>
          <span className="text-[13px] text-muted">{v[st]}</span>
          <button className="btn btn-ghost ml-auto" onClick={() => { clear(); onClose(); }}>{v.back}</button>
        </div>
      </div>
    </div>
  );
}
