"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { isValidEmail, normalizeEmail, isValidPassword } from "@/lib/validation";
import { changePasswordWithCode, requestPasswordResetCode, resetPassword } from "@/lib/api";

type Step = "email" | "code" | "password" | "done";
type Err = "errEmail" | "errCode" | "errShort" | "errMismatch" | "";

export default function ResetPassword({ onBack, email: accountEmail, inSettings = false }: { onBack: () => void; email?: string; inSettings?: boolean }) {
  const { t, f } = useI18n();
  const r = t.reset;
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(accountEmail ?? "");
  const [code, setCode] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [err, setErr] = useState<Err>("");
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);

  const go = (s: Step) => { setErr(""); setServerError(""); setStep(s); };

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeEmail(email);
    if (!isValidEmail(normalized)) return setErr("errEmail");
    setEmail(normalized);
    setBusy(true);
    try {
      await requestPasswordResetCode(normalized);
      setCode("");
      go("code");
    } catch (error) {
      setServerError(error instanceof Error ? error.message : r.requestFailed);
    } finally { setBusy(false); }
  };
  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) return setErr("errCode");
    go("password");
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPassword(p1)) return setErr("errShort");
    if (p1 !== p2) return setErr("errMismatch");
    setBusy(true);
    setServerError("");
    try {
      if (inSettings) await changePasswordWithCode(code, p1);
      else await resetPassword(email, code, p1);
      setP1(""); setP2("");
      go("done");
    } catch (error) {
      setServerError(error instanceof Error ? error.message : r.requestFailed);
    } finally { setBusy(false); }
  };

  const error = <div role="alert" className="min-h-[18px] text-[13px] text-warn">{serverError || (err && r[err])}</div>;
  const back = <button type="button" className="btn btn-ghost" onClick={onBack}>{inSettings ? t.common.close : r.toLogin}</button>;

  return (
    <>
      <h1 className="font-display text-[26px] font-semibold">{r.title}</h1>

      {step === "email" && (
        <form onSubmit={sendCode} noValidate className="flex flex-col gap-3.5">
          <p className="text-xs text-muted">{r.intro}</p>
          <label className="field">{t.auth.email}
            <input className="input" type="email" value={accountEmail ?? email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus readOnly={Boolean(accountEmail)} /></label>
          {error}
          <button disabled={busy} className="btn btn-primary w-full py-2.5 disabled:opacity-60">{busy ? "…" : r.sendCode}</button>
          {back}
        </form>
      )}

      {step === "code" && (
        <form onSubmit={verify} noValidate className="flex flex-col gap-3.5">
          <p role="status" className="rounded-lg border border-line bg-soft px-3 py-2 text-xs text-ink">{f(r.codeSent, { email: email.trim() })} {r.mockHint}</p>
          <label className="field">{r.code}
            <input className="input tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus /></label>
          {error}
          <button className="btn btn-primary w-full py-2.5">{r.verify}</button>
          {!accountEmail && <button type="button" className="btn btn-ghost" onClick={() => go("email")}>{r.changeEmail}</button>}
        </form>
      )}

      {step === "password" && (
        <form onSubmit={save} noValidate className="flex flex-col gap-3.5">
          <p className="text-xs text-muted">{r.passwordHint}</p>
          <label className="field">{r.newPassword}
            <input className="input" type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" autoFocus /></label>
          <label className="field">{r.repeat}
            <input className="input" type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" /></label>
          {error}
          <button disabled={busy} className="btn btn-primary w-full py-2.5 disabled:opacity-60">{busy ? "…" : r.save}</button>
        </form>
      )}

      {step === "done" && (
        <div className="flex flex-col gap-3.5">
          <p role="status" className="rounded-lg border border-line bg-soft px-3 py-2.5 text-ink">{inSettings ? r.doneSettings : r.done}</p>
          <button type="button" className="btn btn-primary w-full py-2.5" onClick={onBack}>{inSettings ? t.common.close : r.toLogin}</button>
        </div>
      )}
    </>
  );
}
