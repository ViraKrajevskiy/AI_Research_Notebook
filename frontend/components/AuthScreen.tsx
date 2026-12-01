"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Dict } from "@/lib/i18n";
import type { User } from "@/lib/types";
import LangToggle from "./LangToggle";
import ResetPassword from "./ResetPassword";
import { authenticate, requestRegistrationCode } from "@/lib/api";
import { isValidDisplayName, isValidEmail, isValidEmailCode, isValidPassword, normalizeEmail } from "@/lib/validation";

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="grid place-items-center rounded-lg bg-accent text-[13px] font-bold text-accent-ink">AI</span>
  );
}

type Mode = "login" | "register";

export default function AuthScreen({ onAuth }: { onAuth: (u: User) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [code, setCode] = useState(""); const [codeSent, setCodeSent] = useState(false);
  const [err, setErr] = useState<keyof Dict["auth"] | "">("");
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const t = useI18n().t.auth;
  const reg = mode === "register";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = normalizeEmail(email);
    setErr(""); setServerError("");
    if (!isValidEmail(em)) return setErr("invalidEmail");
    if (!isValidPassword(pass)) return setServerError("Пароль должен содержать от 8 до 128 символов и не состоять только из пробелов.");
    if (reg && !isValidDisplayName(name)) return setServerError("Имя должно содержать от 1 до 150 символов.");
    setBusy(true);
    try {
      if (reg && !codeSent) {
        await requestRegistrationCode(em);
        setCodeSent(true);
        setServerError("Код отправлен. В локальном mock-режиме возьми его из логов backend.");
        return;
      }
      if (reg && !isValidEmailCode(code)) return setServerError("Введи шестизначный код из письма.");
      const user = await authenticate(reg ? "register" : "login", { email: em, password: pass, ...(reg ? { name: name.trim(), code } : {}) });
      onAuth(user);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Не удалось подключиться к серверу");
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-dvh place-items-center overflow-auto bg-bg p-5">
      <div className="flex w-full max-w-[420px] flex-col gap-3.5 rounded-2xl border border-line bg-panel p-6 shadow-[var(--elev)] sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 font-semibold"><Logo /> Research Notebook</div>
          <LangToggle />
        </div>

        {resetOpen ? <ResetPassword onBack={() => setResetOpen(false)} /> : <>
          <h1 className="font-display text-[26px] font-semibold">{reg ? t.signUp : t.signIn}</h1>
          <p className="text-xs text-muted">{t.privacy}</p>
          <div className="flex gap-1 rounded-xl bg-bg p-1">
            {(["login", "register"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setErr(""); setServerError(""); setCodeSent(false); setCode(""); }} aria-pressed={mode === m}
                className={`flex-1 rounded-lg py-1.5 ${mode === m ? "border border-line bg-panel font-semibold" : "text-muted"}`}>{m === "login" ? t.signIn : t.signUp}</button>
            ))}
          </div>
          <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
            {reg && <label className="field">{t.name}<input className="input" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
            <label className="field">{t.email}<input className="input" type="email" value={email} maxLength={254} onChange={(e) => { if (e.target.value !== email) { setCodeSent(false); setCode(""); } setEmail(e.target.value); }} autoComplete="email" /></label>
            {reg && codeSent && <label className="field">Код из письма<input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>}
            <label className="field">{t.password}<input className="input" type="password" value={pass} maxLength={128} onChange={(e) => setPass(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} /></label>
            <div role="alert" className="min-h-[18px] text-[13px] text-warn">{serverError || (err && t[err])}</div>
            <button disabled={busy} className="btn btn-primary w-full py-2.5 disabled:opacity-60">{busy ? "…" : reg && codeSent ? "Подтвердить email" : reg ? t.signUp : t.signIn}</button>
          </form>
          {!reg && <button type="button" className="btn btn-ghost self-start px-0" onClick={() => setResetOpen(true)}>{t.forgot}</button>}
        </>}

      </div>
    </div>
  );
}
