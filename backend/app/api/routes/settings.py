from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.model import User, UserSettings

router = APIRouter(prefix="/settings", tags=["settings"])


class SettingsInput(BaseModel):
    theme: Literal["system", "light", "dark"]
    language: Literal["ru", "en", "uz"]
    accent: Literal["ink", "teal", "plum", "graphite"]
    text_size: Literal["s", "m", "l"]
    brief_answers: bool


def _settings(db: Session, user: User) -> UserSettings:
    result = db.get(UserSettings, user.id)
    if result is None:
        result = UserSettings(user_id=user.id)
        db.add(result)
        db.commit()
        db.refresh(result)
    return result


def _serialize(result: UserSettings):
    return {"theme": result.theme, "language": result.language, "accent": result.accent,
            "size": result.text_size, "brief": result.brief_answers}


@router.get("")
def get_settings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return _serialize(_settings(db, user))


@router.put("")
def update_settings(payload: SettingsInput, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    result = _settings(db, user)
    result.theme = payload.theme
    result.language = payload.language
    result.accent = payload.accent
    result.text_size = payload.text_size
    result.brief_answers = payload.brief_answers
    db.commit()
    return _serialize(result)
