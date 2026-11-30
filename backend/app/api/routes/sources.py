import os
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session as DBSession

from app.core.deps import get_current_user
from app.db.database import Session as SessionLocal, get_db
from app.models.rag import Source
from app.rag import search as rag
from app.rag.ingest import ingest

router = APIRouter()
UPLOAD_DIR = "uploads"
AUDIO_EXT = {".mp3", ".wav", ".m4a", ".mp4", ".webm", ".ogg", ".flac"}
DOC_EXT = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 50 * 1024 * 1024


def _run_ingest(source_id: int):
    with SessionLocal() as db:
        ingest(db, source_id)


@router.post("/notebooks/{nb_id}/sources")
def upload(nb_id: int, bg: BackgroundTasks, file: UploadFile = File(...),
           db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in AUDIO_EXT | DOC_EXT:
        raise HTTPException(400, "Неподдерживаемый формат")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Файл больше 50 МБ")

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    path = os.path.join(UPLOAD_DIR, f"{uuid.uuid4().hex}{ext}")
    with open(path, "wb") as f:
        f.write(data)

    s = Source(notebook_id=nb_id, user_id=user.id, filename=file.filename,
               kind="audio" if ext in AUDIO_EXT else "doc", path=path)
    db.add(s)
    db.commit()
    bg.add_task(_run_ingest, s.id)
    return {"id": s.id, "status": s.status}


@router.get("/sources/{sid}")
def status(sid: int, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    s = db.get(Source, sid)
    if not s or s.user_id != user.id:
        raise HTTPException(404)
    return {"id": s.id, "status": s.status, "error": s.error, "active": s.active}


@router.post("/notebooks/{nb_id}/ask")
def ask(nb_id: int, question: str, db: DBSession = Depends(get_db), user=Depends(get_current_user)):
    return rag.answer(db, nb_id, user.id, question)
