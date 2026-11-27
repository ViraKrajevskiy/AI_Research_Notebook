"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import ru from "@/i18n/Ru_words.json";
import en from "@/i18n/En_words.json";
import uz from "@/i18n/Uz_words.json";

export type Lang = "ru" | "en" | "uz";
export type Dict = typeof ru;

export const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: "ru", short: "RU", name: "Русский" },
  { id: "en", short: "EN", name: "English" },
  { id: "uz", short: "UZ", name: "O‘zbekcha" },
];

// Если в en/uz не хватает ключа из ru, TypeScript подсветит ошибку здесь.
const DICTS: Record<Lang, Dict> = { ru, en, uz };
const KEY = "arn.language";
const isLang = (v: unknown): v is Lang => v === "ru" || v === "en" || v === "uz";

/** Подстановка {name} в строки словаря. */
export const fmt = (s: string, vars: Record<string, string | number> = {}) =>
  s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: Dict; f: typeof fmt };
const I18n = createContext<Ctx>({ lang: "ru", setLang: () => {}, t: ru, f: fmt });

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, set] = useState<Lang>("ru");

  // Один раз при загрузке: сохранённый выбор, иначе язык браузера.
  useEffect(() => {
    let next: Lang = "ru";
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (isLang(saved)) next = saved;
      else {
        const nav = (navigator.language || "").slice(0, 2).toLowerCase();
        if (isLang(nav)) next = nav;
      }
    } catch {}
    set(next);
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback((l: Lang) => {
    set(l);
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {}
  }, []);

  const value = useMemo(() => ({ lang, setLang, t: DICTS[lang], f: fmt }), [lang, setLang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
