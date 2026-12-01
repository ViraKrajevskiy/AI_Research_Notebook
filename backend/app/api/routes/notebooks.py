from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.rag import Notebook
from app.models.rag import Artifact, Source
from app.services.storage import remove as remove_storage
from app.validators import required_text

router = APIRouter(prefix="/notebooks", tags=["notebooks"])


class NotebookInput(BaseModel):
    title: str = Field(min_length=1, max_length=150)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return required_text(value)


def owned_notebook(db: Session, notebook_id: int, user_id) -> Notebook:
    notebook = db.scalar(select(Notebook).where(Notebook.id == notebook_id, Notebook.owner_id == user_id))
    if notebook is None:
        raise HTTPException(status_code=404, detail="Блокнот не найден")
    return notebook


@router.get("")
def list_notebooks(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = db.scalars(select(Notebook).where(Notebook.owner_id == user.id).order_by(Notebook.created_at, Notebook.id))
    return [{"id": item.id, "title": item.title, "created_at": item.created_at} for item in rows]


@router.post("", status_code=201)
def create_notebook(payload: NotebookInput, db: Session = Depends(get_db), user=Depends(get_current_user)):
    notebook = Notebook(owner_id=user.id, title=payload.title.strip())
    if not notebook.title:
        raise HTTPException(status_code=422, detail="Название не может быть пустым")
    db.add(notebook)
    db.commit()
    db.refresh(notebook)
    return {"id": notebook.id, "title": notebook.title, "created_at": notebook.created_at}


@router.delete("/{notebook_id}", status_code=204)
def delete_notebook(notebook_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    notebook = owned_notebook(db, notebook_id, user.id)
    paths = [source.path for source in db.scalars(select(Source).where(Source.notebook_id == notebook_id)).all()]
    paths.extend(path for path in db.scalars(select(Artifact.audio_key).where(Artifact.notebook_id == notebook_id)).all() if path)
    db.delete(notebook)
    db.commit()
    for path in paths:
        remove_storage(path)
