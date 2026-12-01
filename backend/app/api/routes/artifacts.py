from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.routes.notebooks import owned_notebook
from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.rag import Artifact
from app.llm.zehn import validate_provider
from app.services.artifact_service import normalize_artifact_content
from app.services.storage import exists as storage_exists, read_bytes, remove as remove_storage
from app.worker import process_artifact

router = APIRouter(prefix="/notebooks/{notebook_id}/artifacts", tags=["artifacts"])


class ArtifactInput(BaseModel):
    kind: str = Field(pattern="^(guide|brief|timeline|quiz|audio|glossary)$")


def _serialize(artifact: Artifact):
    content = normalize_artifact_content(artifact.content)
    return {"id": str(artifact.id), "kind": artifact.kind, "status": artifact.status,
            "progress": artifact.progress, "title": content.get("title", artifact.kind),
            "lines": content.get("lines", []), "quiz": content.get("quiz", []), "error": artifact.error,
            "tokens_used": artifact.tokens_used, "tokens_estimated": artifact.tokens_estimated,
            "audio_available": bool(artifact.audio_key and storage_exists(artifact.audio_key))}


@router.get("")
def list_artifacts(notebook_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    rows = db.scalars(select(Artifact).where(Artifact.notebook_id == notebook_id).order_by(Artifact.created_at.desc()))
    return [_serialize(item) for item in rows]


@router.post("", status_code=202)
def create_artifact(notebook_id: int, payload: ArtifactInput,
                    request: Request, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    try:
        provider = validate_provider(request.headers.get("x-ai-provider"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    artifact = Artifact(notebook_id=notebook_id, kind=payload.kind, status="generating", progress=0)
    db.add(artifact)
    db.commit()
    db.refresh(artifact)
    try:
        process_artifact.delay(str(artifact.id), provider)
    except Exception as exc:
        artifact.status, artifact.error = "failed", "Очередь генерации временно недоступна"
        db.commit()
        raise HTTPException(status_code=503, detail=artifact.error) from exc
    return _serialize(artifact)


@router.delete("/{artifact_id}", status_code=204)
def delete_artifact(notebook_id: int, artifact_id: UUID, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    artifact = db.scalar(select(Artifact).where(Artifact.id == artifact_id, Artifact.notebook_id == notebook_id))
    if artifact is None:
        raise HTTPException(status_code=404, detail="Материал не найден")
    audio_path = artifact.audio_key
    db.delete(artifact)
    db.commit()
    if audio_path:
        remove_storage(audio_path)


@router.get("/{artifact_id}/audio")
def artifact_audio(notebook_id: int, artifact_id: UUID, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    artifact = db.scalar(select(Artifact).where(Artifact.id == artifact_id, Artifact.notebook_id == notebook_id))
    if artifact is None or not artifact.audio_key or not storage_exists(artifact.audio_key):
        raise HTTPException(status_code=404, detail="Аудио не найдено")
    return StreamingResponse(
        iter([read_bytes(artifact.audio_key)]),
        media_type="audio/mpeg",
        headers={"Content-Disposition": "attachment; filename=audio-overview.mp3"},
    )
