"use client";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Dict } from "@/lib/i18n";
import type { User } from "@/lib/types";
import LangToggle from "./LangToggle";
import ResetPassword from "./ResetPassword";

type Account = { email: string; name: string };
const read = (): Account[] => { try { return JSON.parse(localStorage.getItem("arn.accounts") || "[]"); } catch { return []; } };
const write = (a: Account[]) => { try { localStorage.setItem("arn.accounts", JSON.stringify(a)); } catch {} };

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="grid place-items-center rounded-lg bg-accent text-[13px] font-bold text-accent-ink">AI</span>
  );
}

type Mode = "login" | "register" | "reset";

export default function AuthScreen({ onAuth }: { onAuth: (u: User) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [err, setErr] = useState<keyof Dict["auth"] | "">("");
  const t = useI18n().t.auth;
  const reg = mode === "register";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const em = email.trim().toLowerCase(), list = read();
    if (!/^\S+@\S+\.\S+$/.test(em)) return setErr("invalidEmail");
    if (pass.length < 8) return setErr("shortPassword");
    if (reg) {
      if (!name.trim()) return setErr("missingName");
      if (list.some((a) => a.email === em)) return setErr("exists");
      write([...list, { email: em, name: name.trim() }]);
      return onAuth({ email: em, name: name.trim() });
    }
    const a = list.find((x) => x.email === em);
    if (!a) return setErr("missingAccount");
    onAuth(a);
  };

  return (
    <div className="grid min-h-full place-items-center overflow-auto bg-bg p-5">
      <div className="flex w-full max-w-[400px] flex-col gap-3.5 rounded-2xl border border-line bg-panel p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 font-semibold"><Logo /> Research Notebook</div>
          <LangToggle />
        </div>

        {mode === "reset" ? (
          <ResetPassword onBack={() => { setMode("login"); setErr(""); }} />
        ) : (<>
          <h1 className="font-display text-[26px] font-semibold">{reg ? t.signUp : t.signIn}</h1>
          <p className="text-xs text-muted">{t.privacy}</p>
          <div className="flex gap-1 rounded-xl bg-bg p-1">
            {(["login", "register"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setErr(""); }} aria-pressed={mode === m}
                className={`flex-1 rounded-lg py-1.5 ${mode === m ? "border border-line bg-panel font-semibold" : "text-muted"}`}>{m === "login" ? t.signIn : t.signUp}</button>
            ))}
          </div>
          <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
            {reg && <label className="field">{t.name}<input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
            <label className="field">{t.email}<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
            <label className="field">{t.password}<input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} /></label>
            {!reg && <button type="button" className="-mt-1.5 self-start text-[13px] text-accent hover:underline" onClick={() => { setMode("reset"); setErr(""); }}>{t.forgot}</button>}
            <div role="alert" className="min-h-[18px] text-[13px] text-warn">{err && t[err]}</div>
            <button className="btn btn-primary w-full py-2.5">{reg ? t.signUp : t.signIn}</button>
          </form>
          <p className="text-xs text-muted">{t.demo}</p>
        </>)}

      </div>
    </div>
  );
}