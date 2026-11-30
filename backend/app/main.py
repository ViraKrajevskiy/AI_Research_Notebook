from fastapi import FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db.database import engine

app = FastAPI(title="AI Research Notebook API", version="0.1.0")

@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(status_code=503, content={"status": "unavailable", "database": "disconnected"})
    return {"status": "ok", "database": "connected"}


import app.models as _models  # noqa: F401
from app.api.routes.sources import router as sources_router
from app.api.routes.chat import router as chat_router
from app.api.routes.auth import router as auth_router
from app.api.routes.notebooks import router as notebooks_router
from app.api.routes.notes import router as notes_router
from app.api.routes.artifacts import router as artifacts_router
from app.api.routes.settings import router as settings_router
from app.api.routes.ai import router as ai_router
from app.api.routes.voice import api_router as voice_api_router, ws_router as voice_ws_router

app.include_router(sources_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
app.include_router(notebooks_router, prefix="/api")
app.include_router(notes_router, prefix="/api")
app.include_router(artifacts_router, prefix="/api")
app.include_router(settings_router, prefix="/api")
app.include_router(ai_router, prefix="/api")
app.include_router(voice_api_router, prefix="/api")
app.include_router(voice_ws_router)
