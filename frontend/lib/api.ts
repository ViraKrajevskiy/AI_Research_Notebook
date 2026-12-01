import type { User } from "@/lib/types";

const API = "/api";
let accessToken: string | null = null;

function selectedAIProvider(): string {
  try {
    const value = JSON.parse(localStorage.getItem("arn.model") ?? "null");
    return ["mock", "gemini", "groq", "openai", "zehn"].includes(value) ? value : "mock";
  } catch { return "mock"; }
}

class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type SessionPayload = { access_token: string; user: User };
let sessionRenewal: Promise<SessionPayload> | null = null;

async function raw<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("X-AI-Provider", selectedAIProvider());
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${API}${path}`, { ...init, headers, credentials: "include" });
  if (!response.ok) {
    let message = "Не удалось выполнить запрос";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {}
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

async function renew(): Promise<SessionPayload> {
  const headers = new Headers();
  const response = await fetch(`${API}/auth/refresh`, { method: "POST", headers, credentials: "include" });
  if (!response.ok) throw new Error("Сессия истекла");
  const session = (await response.json()) as SessionPayload;
  accessToken = session.access_token;
  return session;
}

function renewSession(): Promise<SessionPayload> {
  if (!sessionRenewal) {
    sessionRenewal = renew().finally(() => { sessionRenewal = null; });
  }
  return sessionRenewal;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const sentToken = accessToken;
  try {
    return await raw<T>(path, init);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    // Another concurrent request may already have rotated the refresh cookie.
    if (!accessToken || accessToken === sentToken) await renewSession();
    return raw<T>(path, init);
  }
}

export async function requestRegistrationCode(email: string): Promise<void> {
  await raw<void>("/auth/register/code", { method: "POST", body: JSON.stringify({ email }) });
}

export async function requestPasswordResetCode(email: string): Promise<void> {
  await raw<void>("/auth/password/reset/code", { method: "POST", body: JSON.stringify({ email }) });
}

export async function resetPassword(email: string, code: string, password: string): Promise<void> {
  await raw<void>("/auth/password/reset", { method: "POST", body: JSON.stringify({ email, code, password }) });
}

export async function changePasswordWithCode(code: string, password: string): Promise<void> {
  await apiRequest<void>("/auth/password/change/code", {
    method: "POST",
    body: JSON.stringify({ code, password }),
  });
}

export async function authenticate(mode: "login" | "register", data: { email: string; password: string; name?: string; code?: string }): Promise<User> {
  const session = await raw<SessionPayload>(`/auth/${mode === "login" ? "login" : "register"}`, {
    method: "POST",
    body: JSON.stringify(data),
  });
  accessToken = session.access_token;
  return session.user;
}

export async function restoreSession(): Promise<User> {
  return (await renewSession()).user;
}

export async function updateProfileName(name: string): Promise<User> {
  return apiRequest<User>("/auth/me", { method: "PATCH", body: JSON.stringify({ name }) });
}

export async function logout(): Promise<void> {
  try {
    await raw<void>("/auth/logout", { method: "POST" });
  } finally {
    accessToken = null;
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export async function getNotebooks(): Promise<NotebookRecord[]> {
  return apiRequest<NotebookRecord[]>("/notebooks");
}

export async function createNotebook(title: string): Promise<NotebookRecord> {
  return apiRequest<NotebookRecord>("/notebooks", { method: "POST", body: JSON.stringify({ title }) });
}

export type NotebookRecord = { id: number; title: string };
export type AIProvider = { id: "mock" | "gemini" | "groq" | "openai" | "zehn"; name: string; configured: boolean };

export async function getAIProviders(): Promise<AIProvider[]> {
  return (await apiRequest<{ providers: AIProvider[] }>("/ai/providers")).providers;
}

export type AccountSettings = {
  theme: "system" | "light" | "dark";
  language: "ru" | "en" | "uz";
  accent: "ink" | "teal" | "plum" | "graphite";
  size: "s" | "m" | "l";
  brief: boolean;
};

export async function getSettings(): Promise<AccountSettings> {
  return apiRequest<AccountSettings>("/settings");
}

export async function updateSettings(settings: AccountSettings): Promise<AccountSettings> {
  return apiRequest<AccountSettings>("/settings", {
    method: "PUT",
    body: JSON.stringify({ theme: settings.theme, language: settings.language, accent: settings.accent, text_size: settings.size, brief_answers: settings.brief }),
  });
}

export type SourceRecord = { id: number; title: string; kind: string; status: "queued" | "processing" | "ready" | "failed" | "cancelled"; active: boolean; reason?: string | null };
export type StoredCitation = { n: number; source_id: number | null; chunk_id?: number | null; chunk_idx?: number | null; filename?: string; quote: string; page: number | null; start_s: number | null; end_s: number | null };
export type StoredMessage = { id: string; role: "user" | "assistant"; text: string; evidence: string; citations: StoredCitation[]; tokens_used: number; tokens_estimated: boolean };

export async function getSources(notebookId: number): Promise<SourceRecord[]> {
  return apiRequest<SourceRecord[]>(`/notebooks/${notebookId}/sources`);
}

export async function getMessages(notebookId: number): Promise<StoredMessage[]> {
  return apiRequest<StoredMessage[]>(`/notebooks/${notebookId}/messages`);
}

export async function askNotebook(notebookId: number, question: string, viaVoice = false) {
  return apiRequest<{ answer: string; citations: StoredCitation[] }>(`/notebooks/${notebookId}/ask`, {
    method: "POST", body: JSON.stringify({ question, via_voice: viaVoice }),
  });
}

export async function streamAsk(notebookId: number, question: string, onToken: (text: string) => void, viaVoice = false, language: "ru" | "en" | "uz" = "ru"): Promise<void> {
  let sentToken: string | null = null;
  const send = () => {
    sentToken = accessToken;
    return fetch(`${API}/notebooks/${notebookId}/ask/stream`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json", "X-AI-Provider": selectedAIProvider(), "X-User-Language": language, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ question, via_voice: viaVoice }),
    });
  };
  let response = await send();
  if (response.status === 401) {
    if (!accessToken || accessToken === sentToken) await renewSession();
    response = await send();
  }
  if (!response.ok) {
    let message = "Не удалось начать поток ответа";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {}
    throw new Error(message);
  }
  if (!response.body) throw new Error("Сервер вернул пустой поток ответа");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let complete = false;
  const consume = (frame: string) => {
    let event = "message";
    const data: string[] = [];
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) data.push(line.slice(5).trim());
    }
    if (!data.length) return;
    const payload = JSON.parse(data.join("\n")) as { text?: string; detail?: string };
    if (event === "token" && payload.text) onToken(payload.text);
    if (event === "error") throw new Error(payload.detail ?? "Ошибка потока ответа");
    if (event === "done") complete = true;
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      for (const frame of frames) consume(frame);
      if (done) break;
    }
    if (buffer.trim()) consume(buffer);
    if (!complete) throw new Error("Поток ответа завершился неожиданно");
  } finally { reader.releaseLock(); }
}

export async function uploadSource(notebookId: number, file: File): Promise<{ id: number }> {
  const body = new FormData(); body.append("file", file);
  return apiRequest<{ id: number }>(`/notebooks/${notebookId}/sources`, { method: "POST", body });
}

export async function setSourceActive(sourceId: number, active: boolean) {
  return apiRequest<void>(`/sources/${sourceId}`, { method: "PATCH", body: JSON.stringify({ active }) });
}

export async function deleteSource(sourceId: number) {
  return apiRequest<void>(`/sources/${sourceId}`, { method: "DELETE" });
}

export async function cancelSource(sourceId: number) {
  return apiRequest<void>(`/sources/${sourceId}/cancel`, { method: "POST" });
}

export async function retrySource(sourceId: number) {
  return apiRequest<void>(`/sources/${sourceId}/retry`, { method: "POST" });
}

export async function getSourceContent(sourceId: number) {
  return apiRequest<{ text: string; page: number | null; start_s: number | null; end_s: number | null }[]>(`/sources/${sourceId}/content`);
}

export async function speakText(text: string): Promise<Blob> {
  let sentToken: string | null = null;
  const request = () => {
    sentToken = accessToken;
    return fetch(`${API}/voice/speech`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json", "X-AI-Provider": selectedAIProvider(), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ text }),
    });
  };
  let response = await request();
  if (response.status === 401) {
    if (!accessToken || accessToken === sentToken) await renewSession();
    response = await request();
  }
  if (!response.ok) {
    let message = "Не удалось озвучить ответ";
    try { const body = await response.json(); if (typeof body.detail === "string") message = body.detail; } catch {}
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

export async function getSourceFile(sourceId: number): Promise<Blob> {
  let sentToken: string | null = null;
  const request = () => {
    sentToken = accessToken;
    return fetch(`${API}/sources/${sourceId}/file`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, credentials: "include",
    });
  };
  let response = await request();
  if (response.status === 401) {
    if (!accessToken || accessToken === sentToken) await renewSession();
    response = await request();
  }
  if (!response.ok) throw new Error("Не удалось открыть файл");
  return response.blob();
}

export async function getVoiceTicket(): Promise<string> {
  return (await apiRequest<{ ticket: string }>("/ws/ticket", { method: "POST" })).ticket;
}

export type NoteRecord = { id: string; text: string; origin: "manual" | "answer" | "highlight"; source_id: number | null; source_title: string | null; quote: string | null; page: number | null; start_s: number | null };

export async function getNotes(notebookId: number): Promise<NoteRecord[]> {
  return apiRequest<NoteRecord[]>(`/notebooks/${notebookId}/notes`);
}

export async function createNote(notebookId: number, payload: { text: string; origin?: string; cite?: { id: number; quote?: string; loc: { p?: number; t?: number } } }) {
  return apiRequest<NoteRecord>(`/notebooks/${notebookId}/notes`, {
    method: "POST",
    body: JSON.stringify({
      text: payload.text, origin: payload.origin ?? "manual", source_id: payload.cite?.id,
      quote: payload.cite?.quote, page: payload.cite?.loc.p === undefined ? undefined : payload.cite.loc.p + 1,
      start_s: payload.cite?.loc.t,
    }),
  });
}

export async function updateNote(notebookId: number, noteId: string, text: string) {
  return apiRequest<NoteRecord>(`/notebooks/${notebookId}/notes/${noteId}`, { method: "PATCH", body: JSON.stringify({ text }) });
}

export async function deleteNote(notebookId: number, noteId: string) {
  return apiRequest<void>(`/notebooks/${notebookId}/notes/${noteId}`, { method: "DELETE" });
}

export type ArtifactRecord = { id: string; kind: "guide" | "brief" | "timeline" | "quiz" | "audio" | "glossary"; title: string; status: "generating" | "ready" | "failed"; progress: number; lines: { sp?: string; t: string; start_s?: number; end_s?: number }[]; quiz?: { q: string; opts: string[]; ok: number; why: string }[]; error?: string | null; audio_available?: boolean; tokens_used: number; tokens_estimated: boolean };

export async function getArtifacts(notebookId: number): Promise<ArtifactRecord[]> {
  return apiRequest<ArtifactRecord[]>(`/notebooks/${notebookId}/artifacts`);
}

export async function createArtifact(notebookId: number, kind: ArtifactRecord["kind"]) {
  return apiRequest<ArtifactRecord>(`/notebooks/${notebookId}/artifacts`, { method: "POST", body: JSON.stringify({ kind }) });
}

export async function deleteArtifact(notebookId: number, artifactId: string) {
  return apiRequest<void>(`/notebooks/${notebookId}/artifacts/${artifactId}`, { method: "DELETE" });
}

export async function getArtifactAudio(notebookId: number, artifactId: string): Promise<Blob> {
  const path = `${API}/notebooks/${notebookId}/artifacts/${artifactId}/audio`;
  let sentToken: string | null = null;
  const send = () => {
    sentToken = accessToken;
    return fetch(path, { credentials: "include", headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} });
  };
  let response = await send();
  if (response.status === 401) {
    if (!accessToken || accessToken === sentToken) await renewSession();
    response = await send();
  }
  if (!response.ok) throw new Error("Не удалось загрузить аудио");
  return response.blob();
}


