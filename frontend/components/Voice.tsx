"use client";
import { useEffect, useRef, useState } from "react";
import { getVoiceTicket } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./ui";

type State = "idle" | "connecting" | "listening" | "transcribing" | "thinking" | "speaking";
type BrowserVAD = { start: () => Promise<void>; destroy: () => Promise<void>; listening: boolean };

function encodeWav(samples: Float32Array, sampleRate = 16000): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => [...value].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
  write(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); write(8, "WAVE");
  write(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, value < 0 ? value * 32768 : value * 32767, true);
  }
  return buffer;
}

export default function Voice({ notebookId, onResult, onClose }: {
  notebookId: number;
  onResult: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const v = t.voice;
  const [state, setState] = useState<State>("idle");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const media = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const vad = useRef<BrowserVAD | null>(null);
  const vadStream = useRef<MediaStream | null>(null);
  const noSpeechTimer = useRef<number | null>(null);
  const bargeDetected = useRef(false);
  const sessionActive = useRef(false);
  const continuous = useRef(false);
  const starting = useRef(false);

  const stopVad = () => {
    if (noSpeechTimer.current !== null) window.clearTimeout(noSpeechTimer.current);
    noSpeechTimer.current = null;
    const instance = vad.current;
    vad.current = null;
    vadStream.current = null;
    if (instance) void instance.destroy().catch(() => {});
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
    if (noSpeechTimer.current !== null) window.clearTimeout(noSpeechTimer.current);
    noSpeechTimer.current = null;
    setState("transcribing");
    recorder.current.stop();
  };

  const cancelSession = () => {
    cleanup();
    setState("idle");
  };

  const armNoSpeechTimeout = () => {
    if (noSpeechTimer.current !== null) window.clearTimeout(noSpeechTimer.current);
    noSpeechTimer.current = window.setTimeout(() => {
      if (recorder.current?.state !== "recording") return;
      setError(v.noSpeech);
      continuous.current = false;
      cancelSession();
    }, 12000);
  };

  const startVad = async (stream: MediaStream) => {
    if (vad.current) {
      if (!vad.current.listening) await vad.current.start();
      return;
    }
    const { MicVAD } = await import("@ricky0123/vad-web");
    const instance = await MicVAD.new({
      model: "v5",
      baseAssetPath: "/vad/",
      onnxWASMBasePath: "/onnx/",
      getStream: async () => stream,
      pauseStream: async () => {},
      resumeStream: async () => stream,
      positiveSpeechThreshold: 0.38,
      negativeSpeechThreshold: 0.25,
      redemptionMs: 1050,
      preSpeechPadMs: 450,
      minSpeechMs: 250,
      startOnLoad: false,
      onSpeechStart: () => {
        if (recorder.current?.state === "recording") {
          if (noSpeechTimer.current !== null) window.clearTimeout(noSpeechTimer.current);
          noSpeechTimer.current = null;
        }
      },
      onSpeechRealStart: () => {
        if (player.current && continuous.current) {
          bargeDetected.current = true;
          player.current.pause();
          player.current = null;
          if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
          audioUrl.current = null;
          setState("listening");
        }
      },
      onSpeechEnd: (speech: Float32Array) => {
        if (bargeDetected.current && continuous.current) {
          bargeDetected.current = false;
          void start(true, vadStream.current ?? media.current ?? undefined, encodeWav(speech));
          return;
        }
        if (recorder.current?.state === "recording") stopRecording();
      },
    });
    if (!sessionActive.current) {
      await instance.destroy();
      return;
    }
    vad.current = instance;
    vadStream.current = stream;
    await instance.start();
  };

  async function start(preserveLastTurn = false, existingStream?: MediaStream, wavAudio?: ArrayBuffer) {
    if (starting.current) return;
    starting.current = true;
    sessionActive.current = true;
    if (!preserveLastTurn) setAnswer("");
    setError(""); setState("connecting");
    try {
      const ticket = await getVoiceTicket();
      if (!sessionActive.current) return;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error(v.micError);
      if (!window.MediaRecorder) throw new Error(v.recorderUnavailable);
      if (!window.AudioContext) throw new Error(v.vadUnavailable);
      const input = existingStream ?? vadStream.current ?? await navigator.mediaDevices.getUserMedia({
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
            cleanup(); setError(v.playbackError); setState("idle");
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
        recorder.current = null;
        if (!continuous.current) { stopVad(); stopTracks(); }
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

      if (wavAudio) {
        ws.send(JSON.stringify({ type: "start", mime_type: "audio/wav" }));
        ws.send(wavAudio);
        ws.send(JSON.stringify({ type: "stop" }));
        setState("transcribing");
        return;
      }

      await startVad(input);
      if (!sessionActive.current || ws.readyState !== WebSocket.OPEN) return;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((item) => MediaRecorder.isTypeSupported(item));
      const rec = new MediaRecorder(input, mime ? { mimeType: mime } : undefined);
      recorder.current = rec;
      ws.send(JSON.stringify({ type: "start", mime_type: rec.mimeType }));
      rec.ondataavailable = (event) => {
        if (event.data.size && ws.readyState === WebSocket.OPEN) ws.send(event.data);
      };
      rec.onstop = () => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "stop" }));
        setState("transcribing");
      };
      rec.start(250);
      setState("listening");
      armNoSpeechTimeout();
    } catch (reason) {
      const reportError = sessionActive.current;
      continuous.current = false;
      cleanup(); setState("idle");
      if (reportError) setError(reason instanceof Error ? reason.message : v.processingError);
    } finally {
      starting.current = false;
    }
  }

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

  const buttonText = bargeDetected.current ? v.waitForSpeech : state === "listening" ? v.sendNow : state === "speaking" ? v.interrupt : state === "connecting" ? v.cancel : v.speak;
  const buttonDisabled = state === "transcribing" || state === "thinking" || bargeDetected.current;

  return (
    <div className="mx-auto w-full max-w-[760px] shrink-0 px-4 pb-4 pt-2 md:px-6">
      <div className="flex min-h-14 min-w-0 items-center gap-2 rounded-2xl border border-line bg-panel p-1.5 shadow-[var(--elev)]" title={v.hint}>
        <button type="button" onClick={onButton} disabled={buttonDisabled}
          aria-label={buttonText}
          className={`btn btn-primary h-10 max-w-[48%] shrink-0 disabled:opacity-60 ${state === "listening" ? "animate-pulse" : ""}`}>
          <Icon n="mic" size={16} /><span className="truncate">{buttonText}</span>
        </button>
        <div className="min-w-0 flex-1 px-1" aria-live="polite">
          <p className={`truncate text-[13px] ${error ? "text-warn" : "text-muted"}`} role={error ? "alert" : undefined}>
            {error || (answer && state === "speaking" ? v.answerInChat : v[state])}
          </p>
        </div>
        <button type="button" className="btn btn-ghost h-10 shrink-0 px-2.5 sm:px-3.5" onClick={() => { cleanup(); onClose(); }}>{v.back}</button>
      </div>
    </div>
  );
}
