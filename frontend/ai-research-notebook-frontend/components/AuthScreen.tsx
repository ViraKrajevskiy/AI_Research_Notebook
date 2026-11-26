"use client";
import { useState } from "react";
import type { User } from "@/lib/types";

type Account = { email: string; name: string };
const read = (): Account[] => { try { return JSON.parse(localStorage.getItem("arn.accounts") || "[]"); } catch { return []; } };
const write = (a: Account[]) => { try { localStorage.setItem("arn.accounts", JSON.stringify(a)); } catch {} };

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span style={{ width: size, height: size }} className="grid place-items-center rounded-[10px] bg-gradient-to-br from-g1 to-g2 text-[13px] font-bold text-on-g">AI</span>
  );
}

export default function AuthScreen({ onAuth }: { onAuth: (u: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const reg = mode === "register";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const em = email.trim().toLowerCase(), list = read();
    if (!/^\S+@\S+\.\S+$/.test(em)) return setErr("Введите почту в формате name@example.com");
    if (pass.length < 8) return setErr("Пароль должен быть не короче 8 символов");
    if (reg) {
      if (!name.trim()) return setErr("Укажите имя");
      if (list.some((a) => a.email === em)) return setErr("Эта почта уже зарегистрирована. Войдите в аккаунт.");
      write([...list, { email: em, name: name.trim() }]);
      return onAuth({ email: em, name: name.trim() });
    }
    const a = list.find((x) => x.email === em);
    if (!a) return setErr("Аккаунт не найден. Сначала зарегистрируйтесь.");
    onAuth(a);
  };

  return (
    <div className="grid min-h-full place-items-center overflow-auto bg-bg p-5">
      <div className="flex w-full max-w-[400px] flex-col gap-3.5 rounded-[20px] bg-panel p-7 shadow-xl">
        <div className="flex items-center gap-2.5 font-semibold"><Logo /> Research Notebook</div>
        <h1 className="font-display text-[26px] font-semibold tracking-tight">{reg ? "Создать аккаунт" : "Вход"}</h1>
        <p className="text-xs text-muted">Ваши источники и заметки доступны только вам.</p>
        <div className="flex gap-1 rounded-xl bg-bg p-1">
          {(["login", "register"] as const).map((m) => (
            <button key={m} onClick={() => { setMode(m); setErr(""); }} aria-pressed={mode === m}
              className={`flex-1 rounded-[9px] py-1.5 ${mode === m ? "bg-panel font-semibold shadow" : "text-muted"}`}>{m === "login" ? "Вход" : "Регистрация"}</button>
          ))}
        </div>
        <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
          {reg && <label className="field">Имя<input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>}
          <label className="field">Почта<input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          <label className="field">Пароль<input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={reg ? "new-password" : "current-password"} /></label>
          <div role="alert" className="min-h-[18px] text-[13px] text-warn">{err}</div>
          <button className="btn btn-primary w-full py-2.5">{reg ? "Зарегистрироваться" : "Войти"}</button>
        </form>
        <p className="text-xs text-muted">Демо: сервера нет, пароль не сохраняется и не проверяется. Настоящий вход будет через API.</p>
      </div>
    </div>
  );
}
