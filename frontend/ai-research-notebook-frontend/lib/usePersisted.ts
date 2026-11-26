"use client";
import { useEffect, useState } from "react";

/** Состояние в localStorage. ready=true после первого чтения. */
export function usePersisted<T>(key: string, init: T): [T, (v: T) => void, boolean] {
  const [v, setV] = useState<T>(init);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const s = localStorage.getItem(key);
      if (s) {
        const p = JSON.parse(s);
        setV(init && typeof init === "object" && !Array.isArray(init) ? { ...init, ...p } : p);
      }
    } catch {}
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = (n: T) => {
    setV(n);
    try { localStorage.setItem(key, JSON.stringify(n)); } catch {}
  };
  return [v, set, ready];
}
