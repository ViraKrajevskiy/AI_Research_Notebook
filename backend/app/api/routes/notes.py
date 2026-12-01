from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.routes.notebooks import owned_notebook
from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.rag import Message, Note, Source
from app.validators import required_text

router = APIRouter(prefix="/notebooks/{notebook_id}/notes", tags=["notes"])


class NoteInput(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    origin: str = Field(default="manual", pattern="^(manual|answer|highlight)$")
    source_id: int | None = Field(default=None, gt=0)
    quote: str | None = Field(default=None, max_length=20000)
    page: int | None = Field(default=None, ge=1)
    start_s: float | None = Field(default=None, ge=0)
    message_id: UUID | None = None

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        return required_text(value)


class NoteUpdate(BaseModel):
    text: str = Field(min_length=1, max_length=20000)

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        return required_text(value)


def _visible_note(db: Session, notebook_id: int, note_id: UUID, user_id) -> Note:
    owned_notebook(db, notebook_id, user_id)
    note = db.scalar(select(Note).where(Note.id == note_id, Note.notebook_id == notebook_id))
    if note is None:
        raise HTTPException(status_code=404, detail="Заметка не найдена")
    return note


def _serialize(db: Session, note: Note):
    source = db.get(Source, note.source_id) if note.source_id is not None else None
    return {
        "id": str(note.id), "text": note.text, "origin": note.origin,
        "message_id": str(note.message_id) if note.message_id else None,
        "source_id": note.source_id, "source_title": source.filename if source else None,
        "quote": note.quote, "page": note.page, "start_s": note.start_s,
    }


@router.get("")
def list_notes(notebook_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    notes = db.scalars(select(Note).where(Note.notebook_id == notebook_id).order_by(Note.created_at.desc())).all()
    return [_serialize(db, note) for note in notes]


@router.post("", status_code=201)
def create_note(notebook_id: int, payload: NoteInput, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    if payload.source_id is not None:
        source = db.scalar(select(Source).where(
            Source.id == payload.source_id,
            Source.notebook_id == notebook_id,
            or_(Source.owner_id == user.id, Source.owner_id.is_(None)),
        ))
        if source is None:
            raise HTTPException(status_code=404, detail="Источник не найден")
    if payload.message_id is not None:
        message = db.scalar(select(Message).where(Message.id == payload.message_id, Message.notebook_id == notebook_id))
        if message is None:
            raise HTTPException(status_code=404, detail="Сообщение не найдено")
    note = Note(notebook_id=notebook_id, **payload.model_dump())
    db.add(note)
    db.commit()
    db.refresh(note)
    return _serialize(db, note)


@router.patch("/{note_id}")
def update_note(notebook_id: int, note_id: UUID, payload: NoteUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    note = _visible_note(db, notebook_id, note_id, user.id)
    note.text = payload.text.strip()
    if not note.text:
        raise HTTPException(status_code=422, detail="Текст заметки не может быть пустым")
    db.commit()
    return _serialize(db, note)


@router.delete("/{note_id}", status_code=204)
def delete_note(notebook_id: int, note_id: UUID, db: Session = Depends(get_db), user=Depends(get_current_user)):
    note = _visible_note(db, notebook_id, note_id, user.id)
    db.delete(note)
    db.commit()
