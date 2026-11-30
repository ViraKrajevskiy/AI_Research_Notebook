"use client";
import { useEffect, useRef, useState } from "react";
import { getVoiceTicket } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./ui";

type State = "idle" | "connecting" | "listening" | "transcribing" | "thinking" | "speaking";

export default function Voice({ notebookId, onResult, onClose }: {
  notebookId: number;
  onResult: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const v = t.voice;
  const [state, setState] = useState<State>("idle");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const media = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const vadFrame = useRef<number | null>(null);
  const sessionActive = useRef(false);
  const continuous = useRef(false);
  const starting = useRef(false);

  const stopVad = () => {
    if (vadFrame.current !== null) cancelAnimationFrame(vadFrame.current);
    vadFrame.current = null;
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => {});
  };

  const stopTracks = () => {
    media.current?.getTracks().forEach((track) => track.stop());
    media.current = null;
  };

  const cleanup = () => {
    continuous.current = false;
    sessionActive.current = false;
    stopVad();
    if (recorder.current?.state === "recording") recorder.current.stop();
    recorder.current = null;
    stopTracks();
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ type: "cancel" }));
    socket.current?.close();
    socket.current = null;
    player.current?.pause();
    player.current = null;
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
  };

  useEffect(() => cleanup, []);

  const stopRecording = () => {
    if (recorder.current?.state !== "recording") return;
    sessionActive.current = false;
    stopVad();
    setState("transcribing");
    recorder.current.stop();
  };

  const cancelSession = () => {
    cleanup();
    setState("idle");
  };

  const startVad = async (stream: MediaStream) => {
    const context = new AudioContext();
    audioContext.current = context;
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const startedAt = performance.now();
    let noiseFloor = 0;
    let speechStarted = false;
    let silenceStarted: number | null = null;

    const monitor = () => {
      if (!sessionActive.current || recorder.current?.state !== "recording") return;
      analyser.getFloatTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
      const now = performance.now();
      if (now - startedAt < 350) noiseFloor = noiseFloor * 0.8 + rms * 0.2;
      const threshold = Math.max(0.012, noiseFloor * (speechStarted ? 1.8 : 2.5));

      if (rms >= threshold) {
        speechStarted = true;
        silenceStarted = null;
      } else if (speechStarted) {
        silenceStarted ??= now;
        if (now - silenceStarted >= 1200) {
          stopRecording();
          return;
        }
      } else if (now - startedAt >= 12000) {
        setError(v.noSpeech);
        continuous.current = false;
        cancelSession();
        return;
      }
      vadFrame.current = requestAnimationFrame(monitor);
    };
    vadFrame.current = requestAnimationFrame(monitor);
  };

  const start = async (preserveLastTurn = false) => {
    if (starting.current) return;
    starting.current = true;
    sessionActive.current = true;
    if (!preserveLastTurn) { setQuestion(""); setAnswer(""); }
    setError(""); setState("connecting");
    try {
      const ticket = await getVoiceTicket();
      if (!sessionActive.current) return;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(v.micError);
      if (!window.MediaRecorder) throw new Error(v.recorderUnavailable);
      if (!window.AudioContext) throw new Error(v.vadUnavailable);
      const input = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!sessionActive.current) { input.getTracks().forEach((track) => track.stop()); return; }
      media.current = input;

      const scheme = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${scheme}//${location.host}/ws/voice?ticket=${encodeURIComponent(ticket)}&notebook_id=${notebookId}`);
      socket.current = ws;
      let opened = false;
      let resolveOpen: () => void = () => {};
      let rejectOpen: (reason: Error) => void = () => {};

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") {
          const url = URL.createObjectURL(new Blob([event.data], { type: "audio/mpeg" }));
          audioUrl.current = url;
          const audio = new Audio(url);
          player.current = audio;
          setState("speaking");
          void audio.play().catch(() => {
            continuous.current = false;
            setError(v.playbackError); setState("idle");
            URL.revokeObjectURL(url); audioUrl.current = null; player.current = null;
          });
          audio.onended = () => {
            URL.revokeObjectURL(url); audioUrl.current = null; player.current = null; setState("idle");
            if (continuous.current) {
              window.setTimeout(() => {
                if (continuous.current) void start(true);
              }, 180);
            }
          };
          return;
        }

        let payload: { type?: string; text?: string; answer?: string; detail?: string; status?: string };
        try { payload = JSON.parse(event.data); }
        catch { setError(v.invalidResponse); setState("idle"); return; }
        if (payload.type === "transcript" && payload.text) setQuestion(payload.text);
        if (payload.type === "answer" && payload.answer) {
          setAnswer(payload.answer);
          onResult();
        }
        if (payload.type === "error") { continuous.current = false; setError(payload.detail ?? v.processingError); setState("idle"); }
        if (payload.status === "transcribing") setState("transcribing");
        if (payload.status === "thinking") setState("thinking");
        if (payload.status === "speaking") setState("speaking");
        if (payload.status === "speech_unavailable") { continuous.current = false; setError(v.speechUnavailable); setState("idle"); }
      };
      ws.onclose = () => {
        sessionActive.current = false;
        stopVad(); stopTracks(); recorder.current = null;
        if (!opened) rejectOpen(new Error(v.connectionError));
        if (player.current === null) setState("idle");
      };
      await new Promise<void>((resolve, reject) => {
        resolveOpen = resolve;
        rejectOpen = reject;
        ws.onopen = () => { opened = true; resolve(); };
        ws.onerror = () => reject(new Error(v.connectionError));
      });
      if (!sessionActive.current || ws.readyState !== WebSocket.OPEN) {
        ws.close(); stopTracks(); setState("idle"); return;
      }

      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((item) => MediaRecorder.isTypeSupported(item));
      const rec = new MediaRecorder(input, mime ? { mimeType: mime } : undefined);
      recorder.current = rec;
      ws.send(JSON.stringify({ type: "start", mime_type: rec.mimeType }));
      rec.ondataavailable = (event) => {
        if (event.data.size && ws.readyState === WebSocket.OPEN) ws.send(event.data);
      };
      rec.onstop = () => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "stop" }));
        stopTracks(); setState("transcribing");
      };
      rec.start(250);
      setState("listening");
      try { await startVad(input); }
      catch { setError(v.vadUnavailable); }
    } catch (reason) {
      const reportError = sessionActive.current;
      continuous.current = false;
      cleanup(); setState("idle");
      if (reportError) setError(reason instanceof Error ? reason.message : v.processingError);
    } finally {
      starting.current = false;
    }
  };

  const activate = () => {
    if (state === "speaking") cleanup();
    continuous.current = true;
    void start();
  };

  const onButton = () => {
    if (state === "connecting") cancelSession();
    else if (state === "listening") stopRecording();
    else if (state === "idle" || state === "speaking") activate();
  };

  const buttonText = state === "listening" ? v.sendNow : state === "speaking" ? v.interrupt : state === "connecting" ? v.cancel : v.speak;
  const buttonDisabled = state === "transcribing" || state === "thinking";

  return (
    <div className="flex flex-col gap-2 px-5 pb-5 pt-1.5 md:px-8">
      <div className="rounded-2xl border border-line bg-panel p-4" aria-live="polite">
        <p className="text-xs text-muted">{v.hint}</p>
        {error && <p role="alert" className="mt-2 text-sm text-warn">{error}</p>}
        {question && <p className="mt-2 font-medium">{v.you}: {question}</p>}
        {answer && <p className="mt-1 whitespace-pre-line font-serif leading-relaxed">{answer}</p>}
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={onButton} disabled={buttonDisabled}
            aria-label={buttonText}
            className={`btn btn-primary disabled:opacity-60 ${state === "listening" ? "animate-pulse" : ""}`}>
            <Icon n="mic" size={16} />{buttonText}
          </button>
          <span className="text-[13px] text-muted">{v[state]}</span>
          <button className="btn btn-ghost ml-auto" onClick={() => { cleanup(); onClose(); }}>{v.back}</button>
        </div>
      </div>
    </div>
  );
}
