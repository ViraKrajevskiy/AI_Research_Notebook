import mimetypes
import os
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from app.api.routes.notebooks import owned_notebook
from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.rag import Chunk, Source
from app.services.storage import exists as storage_exists
from app.services.storage import read_bytes, remove as remove_storage, store_upload
from app.worker import process_source

router = APIRouter()
AUDIO_EXT = {".mp3", ".wav", ".m4a", ".mp4", ".webm", ".ogg", ".flac"}
DOC_EXT = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 50 * 1024 * 1024


@router.post("/notebooks/{nb_id}/sources", status_code=202)
def upload(nb_id: int, file: UploadFile = File(...), db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, nb_id, user.id)
    if not file.filename:
        raise HTTPException(400, "У файла нет имени")
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in AUDIO_EXT | DOC_EXT:
        raise HTTPException(400, "Неподдерживаемый формат")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Файл больше 50 МБ")

    filename = file.filename.replace("\\", "/").rsplit("/", 1)[-1]
    path = store_upload(data, ext)
    source = Source(notebook_id=nb_id, owner_id=user.id, filename=filename,
                    kind="audio" if ext in AUDIO_EXT else "doc", path=path)
    db.add(source)
    try:
        db.commit()
    except Exception:
        db.rollback()
        remove_storage(path)
        raise
    try:
        process_source.delay(source.id)
    except Exception as exc:
        db.delete(source)
        db.commit()
        remove_storage(path)
        raise HTTPException(status_code=503, detail="Очередь обработки временно недоступна") from exc
    return {"id": source.id, "status": source.status}


@router.get("/sources/{sid}")
def status(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.get(Source, sid)
    if not source or source.owner_id != user.id:
        raise HTTPException(404)
    return {"id": source.id, "filename": source.filename, "kind": source.kind,
            "status": source.status, "error": source.error, "active": source.active}


@router.get("/sources/{sid}/content")
def content(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None:
        raise HTTPException(404, detail="Источник не найден")
    chunks = db.scalars(select(Chunk).where(Chunk.source_id == sid).order_by(Chunk.idx)).all()
    return [{"text": c.text, "page": c.page, "start_s": c.start_s, "end_s": c.end_s} for c in chunks]


@router.get("/sources/{sid}/file")
def source_file(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None or not storage_exists(source.path):
        raise HTTPException(404, detail="Файл не найден")
    body = read_bytes(source.path)
    media_type = mimetypes.guess_type(source.filename)[0] or "application/octet-stream"
    return StreamingResponse(iter([body]), media_type=media_type,
                             headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(source.filename)}"})


@router.delete("/sources/{sid}", status_code=204)
def delete_source(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None:
        raise HTTPException(404, detail="Источник не найден")
    path = source.path
    db.delete(source)
    db.commit()
    remove_storage(path)


@router.post("/sources/{sid}/cancel")
def cancel_source(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None:
        raise HTTPException(404, detail="Источник не найден")
    if source.status not in {"queued", "processing"}:
        raise HTTPException(409, detail="Источник уже не обрабатывается")
    source.status, source.error = "cancelled", None
    db.commit()
    return {"id": source.id, "status": source.status}


@router.post("/sources/{sid}/retry")
def retry_source(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None:
        raise HTTPException(404, detail="Источник не найден")
    source.status, source.error, source.active = "queued", None, False
    db.commit()
    try:
        process_source.delay(source.id)
    except Exception as exc:
        source.status, source.error = "failed", "Очередь обработки временно недоступна"
        db.commit()
        raise HTTPException(status_code=503, detail=source.error) from exc
    return {"id": source.id, "status": source.status}


@router.get("/notebooks/{nb_id}/sources")
def list_sources(nb_id: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, nb_id, user.id)
    sources = db.scalars(select(Source).where(Source.notebook_id == nb_id, Source.owner_id == user.id)
                         .order_by(Source.created_at.desc()))
    return [{"id": s.id, "title": s.filename, "kind": s.kind, "status": s.status,
             "active": s.active, "reason": s.error} for s in sources]


class ActiveInput(BaseModel):
    active: bool


@router.patch("/sources/{sid}")
def update_source(sid: int, payload: ActiveInput, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    source = db.scalar(select(Source).where(Source.id == sid, Source.owner_id == user.id))
    if source is None:
        raise HTTPException(404, detail="Источник не найден")
    source.active = payload.active
    db.commit()
    return {"id": source.id, "active": source.active}
