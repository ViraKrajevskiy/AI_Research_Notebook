"use client";
import { useState } from "react";
import type { Cite, Note } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./ui";

type Props = { notes: Note[]; onCite: (cite: Cite) => void; onAdd: (t: string) => void; onEdit: (id: string, t: string) => void; onDelete: (id: string) => void };

export default function Notes({ notes, onCite, onAdd, onEdit, onDelete }: Props) {
  const { t: dict, f } = useI18n();
  const t0 = dict.notes;
  const [t, setT] = useState("");
  const add = (e: React.FormEvent) => { e.preventDefault(); if (t.trim()) { onAdd(t.trim()); setT(""); } };
  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={add} className="flex flex-col gap-2">
        <label className="field">{t0.newNote}
          <textarea className="input min-h-[72px] resize-y" value={t} onChange={(e) => setT(e.target.value)} placeholder={t0.placeholder} /></label>
        <button className="btn btn-primary self-start" disabled={!t.trim()}>{t0.save}</button>
      </form>
      {notes.length === 0 && <p className="text-muted">{t0.empty}</p>}
      {notes.map((n) => (
        <div key={n.id} className="rounded-xl border border-line bg-bg p-3">
          {n.cite && <button className="btn btn-sm" onClick={() => onCite(n.cite!)}>{t0.openFragment}</button>}
          {(n.fromKey || n.from) && <p className="mb-1.5 text-xs text-muted">{f(t0.from, { from: n.fromKey ? t0.fromAssistant : n.from! })}</p>}
          <textarea aria-label={t0.textAria} className="w-full resize-y bg-transparent font-serif leading-relaxed outline-none" rows={3}
            defaultValue={n.text} onBlur={(e) => e.target.value.trim() && onEdit(n.id, e.target.value.trim())} />
          <button className="btn btn-ghost btn-danger btn-sm -ml-2" onClick={() => onDelete(n.id)}><Icon n="trash" size={14} />{t0.delete}</button>
        </div>
      ))}
    </div>
  );
}
