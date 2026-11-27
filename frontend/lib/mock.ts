import type { ArtKind, Artifact, Msg, Notebook, Prefs, Source } from "./types";

export const DEFAULT_PREFS: Prefs = { mode: "system", accent: "ink", size: "m", brief: false };

export const SOURCES: Source[] = [
  { id: 1, title: "Raft: In Search of an Understandable Consensus", kind: "pdf", status: "ready", active: true, paras: [
    { pg: 1, t: "Консенсус — основа отказоустойчивых систем: набор серверов должен договориться об одной последовательности команд, даже если часть узлов отказала." },
    { pg: 2, t: "Paxos долгое время был стандартом, но его сложно понять и ещё сложнее реализовать правильно: описание ориентировано на единичное решение, а не на журнал команд." },
    { pg: 3, t: "Raft разделяет консенсус на независимые части: выбор лидера, репликацию журнала и безопасность. Такое разбиение уменьшает число состояний, которые нужно держать в голове." },
    { pg: 5, t: "Лидер принимает команды от клиентов, добавляет их в свой журнал и реплицирует на остальные узлы. Запись считается принятой после подтверждения большинством." } ] },
  { id: 2, title: "Лекция 7. Консенсус", kind: "mp3", status: "ready", active: true, dur: 6730, lines: [
    { t: 1498, s: "Сегодня сравниваем два подхода к консенсусу: Paxos и Raft." },
    { t: 1534, s: "У Paxos роли и фазы описаны очень абстрактно, поэтому на практике каждая команда достраивает детали по-своему, и реализации расходятся." },
    { t: 1571, s: "Raft эту проблему снимает: правила записаны конкретно, вплоть до таймаутов выборов." },
    { t: 1620, s: "Перейдём к выбору лидера." } ] },
  { id: 3, title: "Мои заметки.md", kind: "md", status: "ready", active: true, paras: [
    { pg: 1, t: "Raft: сильный лидер. Все записи идут через него, поэтому порядок команд определён однозначно." },
    { pg: 1, t: "Не забыть: таймаут выборов выбирается случайно, чтобы избежать расщепления голосов." } ] },
  { id: 4, title: "Слайды, неделя 8.pdf", kind: "pdf", status: "processing", progress: 38, active: false, paras: [{ pg: 1, t: "Репликация состояния: журнал, снимки и восстановление после сбоя." }] },
  { id: 5, title: "CAP review.docx", kind: "docx", status: "failed", reasonKey: "password", active: false, paras: [{ pg: 1, t: "CAP-теорема: при разделении сети приходится выбирать между согласованностью и доступностью." }] },
];

/** Заглушка ответа. Позже заменить запросом к API (SSE). */
export function reply(q: string, sources: Source[]): Msg {
  const act = sources.filter((s) => s.active && s.status === "ready");
  if (!act.length) return { role: "a", parts: [], note: "noActive", badges: [{ k: "none", w: true }] };
  const words = q.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  const matches = act.flatMap((source) => {
    const cited = (quote: string, loc: import("./types").Loc, tip: string) => ({ id: source.id, quote, loc, tip });
    return (source.paras ?? []).map((p, i) => cited(p.t, { p: i }, source.title + " · " + p.pg))
      .concat((source.lines ?? []).map((line) => cited(line.s, { t: line.t }, source.title + " · " + new Date(line.t * 1000).toISOString().slice(11, 19))));
  }).filter((match) => words.some((word) => match.quote.toLowerCase().includes(word))).slice(0, 3);
  if (!matches.length) return { role: "a", parts: [], note: "noMatch", badges: [{ k: "insufficient", w: true }] };
  return { role: "a", parts: matches.flatMap((match, i): Msg["parts"] => [match.quote + " ", { ...match, n: i + 1 }, "\n\n"]), badges: [{ k: "found" }] };
}

/* ===== Блокноты, загрузка, заметки, Studio, голос (заглушки) ===== */
export const NOTEBOOKS: Notebook[] = [
  { id: "nb1", title: "Distributed Systems Midterm" },
  { id: "nb2", title: "Q4 Market Research" },
];

export const MAX_MB = 200;
export const ACCEPT = ".pdf,.docx,.txt,.md,.mp3,.wav,.m4a,.mp4,.webm";
const KIND: Record<string, string> = { pdf: "pdf", docx: "docx", txt: "md", md: "md", mp3: "mp3", wav: "wav", m4a: "m4a", mp4: "mp4", webm: "webm" };
const AUDIO = ["mp3", "wav", "m4a", "mp4", "webm"];
const extOf = (n: string) => n.split(".").pop()?.toLowerCase() ?? "";

export type FileError = { k: "errFormat" | "errSize"; name: string; ext: string; mb: number };

/** Возвращает код ошибки, а не готовый текст: сообщение собирается при показе, поэтому следует за языком. */
export function checkFile(f: File): FileError | null {
  const ext = extOf(f.name);
  if (!KIND[ext]) return { k: "errFormat", name: f.name, ext, mb: MAX_MB };
  if (f.size > MAX_MB * 1024 * 1024) return { k: "errSize", name: f.name, ext, mb: MAX_MB };
  return null;
}

/** Заглушка. Позже: POST /api/sources (multipart) и статусы через SSE. */
export function fileToSource(f: File, id: number): Source {
  const ext = extOf(f.name);
  const base = { id, title: f.name, kind: KIND[ext], status: "queued" as const, progress: 0, active: false };
  return AUDIO.includes(ext)
    ? { ...base, dur: 600, lines: [{ t: 0, s: "Расшифровка появится после обработки." }] }
    : { ...base, paras: [{ pg: 1, t: "Текст появится после обработки файла." }] };
}

/** Названия типов артефактов лежат в словаре: t.studio.kinds[kind]. */
export const KINDS: ArtKind[] = ["guide", "glossary", "brief", "timeline", "quiz", "audio"];

/** Заглушка. Позже: POST /api/artifacts и проверка по фрагментам источников. */
export function makeArtifact(kind: ArtKind, id: number, sources: Source[]): Artifact {
  const names = sources.filter((s) => s.active && s.status === "ready").map((s) => s.title).join(", ");
  const title = kind; // для показа используется t.studio.kinds[kind]
  const base: Artifact = { id, kind, title, status: "generating", progress: 0, lines: [] };
  if (kind === "glossary") {
    const lines = sources.filter((s) => s.active && s.status === "ready").flatMap((s) =>
      [...(s.paras ?? []).map((p) => p.t), ...(s.lines ?? []).map((l) => l.s)].flatMap((text) => {
        const match = text.match(/^([^.—:\n]{2,40})\s*[—:]\s*(.+)/u);
        return match ? [{ t: match[1].trim() + " — " + match[2] + " (" + s.title + ")" }] : [];
      }));
    return { ...base, lines: lines.length ? lines : [{ t: "В активных источниках не найдено явных определений." }] };
  }
  if (kind === "quiz") return { ...base, quiz: [
    { q: "Как в Raft выбирается лидер?", opts: ["Назначается вручную", "Голосованием узлов по таймауту", "Берётся самый старый узел"], ok: 1, why: "Таймаут выборов случаен, чтобы избежать расщепления голосов. Источник: «Мои заметки», раздел 1." },
    { q: "Когда запись в журнале Raft считается принятой?", opts: ["После записи на лидере", "После подтверждения большинством", "После подтверждения всеми"], ok: 1, why: "Лидер реплицирует запись, и она принята после подтверждения большинством. Источник: Raft, стр. 5." },
  ] };
  if (kind === "audio") return { ...base, lines: [
    { sp: "A", t: "Сегодня разбираем, чем Raft отличается от Paxos." },
    { sp: "B", t: "Главное различие в понятности: Raft делит консенсус на выбор лидера, репликацию журнала и безопасность." },
    { sp: "A", t: "А на лекции отмечали, что в Paxos роли описаны абстрактно, и реализации расходятся." },
    { sp: "B", t: "Поэтому в заметках записано: у Raft сильный лидер, все записи идут через него." },
  ] };
  return { ...base, lines: [
    { t: `Основано на источниках: ${names}.` },
    { t: "Paxos и Raft решают одну задачу: согласование команд в кластере." },
    { t: "Raft разбивает консенсус на выбор лидера, репликацию журнала и безопасность." },
    { t: "Нет данных: сравнение производительности алгоритмов." },
  ] };
}
