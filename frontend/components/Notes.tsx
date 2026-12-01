"use client";
import { useEffect, useState } from "react";
import type { Cite, Note } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./ui";
import MarkdownContent from "./MarkdownContent";

type Props = {
  notes: Note[];
  onCite: (cite: Cite) => void;
  onAdd: (text: string) => Promise<boolean>;
  onEdit: (id: string, text: string) => Promise<boolean>;
  onDelete: (id: string) => void;
};

function NoteCard({ note, onCite, onEdit, onDelete }: {
  note: Note; onCite: (cite: Cite) => void; onEdit: Props["onEdit"]; onDelete: Props["onDelete"];
}) {
  const { t, f } = useI18n();
  const dict = t.notes;
  const [text, setText] = useState(note.text);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setText(note.text); }, [note.text]);

  const save = async () => {
    const value = text.trim();
    if (!value || value === note.text || saving) return;
    setSaving(true);
    const ok = await onEdit(note.id, value);
    setSaved(ok);
    if (ok) setEditing(false);
    setSaving(false);
  };

  return (
    <article className="min-w-0 rounded-xl border border-line bg-bg p-3">
      {note.cite && <button className="btn btn-sm mb-2" onClick={() => onCite(note.cite!)}><Icon n="book" size={14} />{dict.openFragment}</button>}
      {(note.fromKey || note.from) && <p className="mb-1.5 text-xs text-muted">{f(dict.from, { from: note.fromKey ? dict.fromAssistant : note.from! })}</p>}
      {editing ? <>
        <label className="sr-only" htmlFor={`note-${note.id}`}>{dict.textAria}</label>
        <textarea id={`note-${note.id}`} className="w-full min-w-0 resize-y bg-transparent font-serif leading-relaxed outline-none" rows={3}
          value={text} onChange={(event) => { setText(event.target.value); setSaved(false); }} />
      </> : <MarkdownContent text={text} />}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button className="btn btn-sm" onClick={() => setEditing(!editing)}>{editing ? dict.preview : dict.edit}</button>
        {editing && <button className="btn btn-sm" onClick={() => void save()} disabled={saving || !text.trim() || text.trim() === note.text}>
          {saving ? dict.saving : dict.saveChanges}
        </button>}
        {saved && <span role="status" className="text-xs text-accent">{dict.saved}</span>}
        <button className="btn btn-ghost btn-danger btn-sm ml-auto" onClick={() => onDelete(note.id)}><Icon n="trash" size={14} />{dict.delete}</button>
      </div>
    </article>
  );
}

export default function Notes({ notes, onCite, onAdd, onEdit, onDelete }: Props) {
  const { t } = useI18n();
  const dict = t.notes;
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || saving) return;
    setSaving(true);
    const ok = await onAdd(value);
    setSaving(false);
    if (ok) { setText(""); setSaved(true); }
  };

  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto pb-2">
      <div className="rounded-xl border border-line bg-bg p-3">
        <p className="mb-3 text-xs leading-relaxed text-muted">{dict.hint}</p>
        <form onSubmit={(event) => void add(event)} className="flex flex-col gap-2">
          <label className="field">{dict.newNote}
            <textarea className="input min-h-[88px] resize-y" value={text} onChange={(event) => { setText(event.target.value); setSaved(false); }} placeholder={dict.placeholder} /></label>
          <div className="flex items-center gap-2">
            <button className="btn btn-primary" disabled={!text.trim() || saving}>{saving ? dict.saving : dict.save}</button>
            {saved && <span role="status" className="text-xs text-accent">{dict.saved}</span>}
          </div>
        </form>
      </div>
      {notes.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm leading-relaxed text-muted">{dict.empty}</p> : (
        <>
          <h3 className="px-1 text-xs font-semibold text-muted">{dict.savedNotes} · {notes.length}</h3>
          {notes.map((note) => <NoteCard key={note.id} note={note} onCite={onCite} onEdit={onEdit} onDelete={onDelete} />)}
        </>
      )}
    </div>
  );
}
