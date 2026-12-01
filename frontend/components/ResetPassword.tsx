"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { isValidEmail, normalizeEmail, isValidPassword } from "@/lib/validation";

type Step = "email" | "code" | "password" | "done";
type Err = "errEmail" | "errCode" | "errShort" | "errMismatch" | "";

/** Демо-сброс пароля: почта → код → новый пароль. Код показывается на экране, письмо не отправляется.
 *  Позже: POST /auth/password/forgot, /auth/password/verify, /auth/password/reset (токен приходит по почте). */
export default function ResetPassword({ onBack }: { onBack: () => void }) {
  const { t, f } = useI18n();
  const r = t.reset;
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [code, setCode] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [err, setErr] = useState<Err>("");

  const go = (s: Step) => { setErr(""); setStep(s); };

  const sendCode = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) return setErr("errEmail");
    setEmail(normalized);
    // Всегда одинаковый ответ, независимо от того, есть ли аккаунт (нельзя узнать, кто зарегистрирован).
    setSent(String(Math.floor(100000 + Math.random() * 900000)));
    setCode("");
    go("code");
  };
  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() !== sent) return setErr("errCode");
    go("password");
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPassword(p1)) return setErr("errShort");
    if (p1 !== p2) return setErr("errMismatch");
    setP1(""); setP2("");
    go("done");
  };

  const error = <div role="alert" className="min-h-[18px] text-[13px] text-warn">{err && r[err]}</div>;
  const back = <button type="button" className="btn btn-ghost" onClick={onBack}>{r.toLogin}</button>;

  return (
    <>
      <h1 className="font-display text-[26px] font-semibold">{r.title}</h1>

      {step === "email" && (
        <form onSubmit={sendCode} noValidate className="flex flex-col gap-3.5">
          <p className="text-xs text-muted">{r.intro}</p>
          <label className="field">{t.auth.email}
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus /></label>
          {error}
          <button className="btn btn-primary w-full py-2.5">{r.sendCode}</button>
          {back}
        </form>
      )}

      {step === "code" && (
        <form onSubmit={verify} noValidate className="flex flex-col gap-3.5">
          <p className="text-xs text-muted">{f(r.codeSent, { email: email.trim() })}</p>
          <p className="rounded-lg border border-line bg-soft px-3 py-2 text-xs text-ink">{f(r.demoNote, { code: sent })}</p>
          <label className="field">{r.code}
            <input className="input tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus /></label>
          {error}
          <button className="btn btn-primary w-full py-2.5">{r.verify}</button>
          <button type="button" className="btn btn-ghost" onClick={() => go("email")}>{r.changeEmail}</button>
        </form>
      )}

      {step === "password" && (
        <form onSubmit={save} noValidate className="flex flex-col gap-3.5">
          <p className="text-xs text-muted">{r.demoPassword}</p>
          <label className="field">{r.newPassword}
            <input className="input" type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" autoFocus /></label>
          <label className="field">{r.repeat}
            <input className="input" type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" /></label>
          {error}
          <button className="btn btn-primary w-full py-2.5">{r.save}</button>
        </form>
      )}

      {step === "done" && (
        <div className="flex flex-col gap-3.5">
          <p role="status" className="rounded-lg border border-line bg-soft px-3 py-2.5 text-ink">{r.done}</p>
          <button type="button" className="btn btn-primary w-full py-2.5" onClick={onBack}>{r.toLogin}</button>
        </div>
      )}
    </>
  );
}
