import asyncio
import json
import logging
import os
import tempfile
import uuid
from secrets import token_urlsafe

from fastapi import APIRouter, Depends, Request, WebSocket, WebSocketDisconnect
from fastapi import HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator
from app.api.routes.notebooks import owned_notebook
from app.core.deps import get_current_user
from app.db.database import Session as SessionLocal
from app.llm import zehn
from app.models.rag import Notebook
from app.rag.search import answer
from app.validators import required_text
from app.api.routes.chat import _recent_history, _store_turn

api_router = APIRouter(tags=["voice"])
ws_router = APIRouter(prefix="/ws")
MAX_AUDIO_BYTES = 50 * 1024 * 1024
MAX_SPEECH_CHARS = 4096
log = logging.getLogger(__name__)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_SPEECH_CHARS)

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        return required_text(value)


@api_router.post("/voice/speech")
def speech(payload: SpeechRequest, user=Depends(get_current_user)):
    try:
        audio = zehn.speak(payload.text)
    except Exception as exc:
        log.warning("Answer speech failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Не удалось озвучить ответ. Проверь доступность Zehn TTS.") from exc
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


async def _reject_voice(websocket: WebSocket, reason: str, detail: str) -> None:
    log.warning("Voice websocket rejected: %s", reason)
    await websocket.send_json({"type": "error", "detail": detail})
    await websocket.close(code=1008)


@api_router.post("/ws/ticket")
def create_ticket(request: Request, user=Depends(get_current_user)):
    try:
        from redis import Redis

        ticket = token_urlsafe(32)
        try:
            provider = zehn.validate_provider(request.headers.get("x-ai-provider"))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        zehn_status = next(item for item in zehn.provider_status() if item["id"] == "zehn")
        if zehn.AI_MODE == "mock" or not zehn_status["configured"]:
            raise HTTPException(status_code=503, detail="Голосовой ввод требует действительного ключа Zehn для распознавания речи.")
        client = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=1)
        ticket_data = json.dumps({"user_id": str(user.id), "provider": provider})
        if not client.set(f"ws:ticket:{ticket}", ticket_data, ex=30, nx=True):
            raise RuntimeError("Could not store websocket ticket")
        return {"ticket": ticket, "expires_in": 30}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Сервис голосового режима временно недоступен") from exc


def _transcribe_audio(audio: bytes, suffix: str) -> str:
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(audio)
        path = tmp.name
    try:
        segments = zehn.transcribe(path)
        question = " ".join(segment["text"] for segment in segments).strip()
        if not question:
            raise ValueError("Не удалось распознать речь")
        return question
    finally:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass


def _answer_voice_turn(notebook_id: int, user_id: uuid.UUID, question: str, provider: str):
    with SessionLocal() as db:
        owned_notebook(db, notebook_id, user_id)
        history = _recent_history(db, notebook_id)
        result = answer(db, notebook_id, user_id, question, history=history, provider=provider)
        ids = _store_turn(db, notebook_id, question, result["answer"], result["citations"], True, result.get("usage"))
    return {"question": question, **ids, **result}


@ws_router.websocket("/voice")
async def voice_socket(websocket: WebSocket, ticket: str, notebook_id: int):
    # Accept first so preflight failures can be returned as a useful WS error
    # instead of an opaque HTTP 403 during the handshake.
    await websocket.accept()
    try:
        from redis import Redis

        redis = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=1)
        raw_user_id = redis.getdel(f"ws:ticket:{ticket}")
    except Exception:
        await _reject_voice(websocket, "ticket_store_unavailable", "Сервис голосового режима временно недоступен")
        return
    if not raw_user_id:
        await _reject_voice(websocket, "ticket_missing_or_expired", "Билет голосовой сессии истёк. Нажми кнопку записи ещё раз.")
        return
    try:
        ticket = json.loads(raw_user_id.decode())
        user_id = uuid.UUID(ticket["user_id"])
        provider = ticket["provider"]
        provider = zehn.validate_provider(provider)
    except (ValueError, UnicodeDecodeError, KeyError, TypeError, json.JSONDecodeError):
        await _reject_voice(websocket, "ticket_invalid", "Билет голосовой сессии некорректен. Перезапусти запись.")
        return

    try:
        with SessionLocal() as db:
            notebook = db.get(Notebook, notebook_id)
            if notebook is None or notebook.owner_id != user_id:
                await _reject_voice(websocket, "notebook_access_denied", "Нет доступа к выбранному блокноту для голосовой записи.")
                return
    except Exception:
        log.exception("Voice websocket preflight failed")
        await _reject_voice(websocket, "notebook_check_failed", "Не удалось проверить доступ к блокноту. Повтори запись.")
        return

    audio = bytearray()
    suffix = ".webm"
    stage = "recording"
    try:
        while True:
            message = await websocket.receive()
            if message.get("bytes") is not None:
                audio.extend(message["bytes"])
                if len(audio) > MAX_AUDIO_BYTES:
                    await websocket.send_json({"type": "error", "detail": "Аудио превышает лимит 50 МБ"})
                    await websocket.close(code=1009)
                    return
                continue
            data = json.loads(message.get("text") or "{}")
            if data.get("type") == "start":
                mime = str(data.get("mime_type", "")).lower()
                suffix = ".m4a" if "mp4" in mime else ".ogg" if "ogg" in mime else ".wav" if "wav" in mime else ".webm"
                continue
            if data.get("type") == "stop":
                break
            if data.get("type") == "cancel":
                await websocket.close(code=1000)
                return
        if not audio:
            await websocket.send_json({"type": "error", "detail": "Не получена аудиозапись"})
            await websocket.close(code=1000)
            return
        stage = "transcription"
        await websocket.send_json({"type": "status", "status": "transcribing"})
        question = await asyncio.to_thread(_transcribe_audio, bytes(audio), suffix)
        await websocket.send_json({"type": "transcript", "text": question})
        stage = "answer"
        await websocket.send_json({"type": "status", "status": "thinking"})
        result = await asyncio.to_thread(_answer_voice_turn, notebook_id, user_id, question, provider)
        await websocket.send_json({"type": "answer", **result})
        stage = "speech"
        try:
            await websocket.send_json({"type": "status", "status": "speaking"})
            audio_reply = await asyncio.to_thread(zehn.speak, result["answer"])
            await websocket.send_bytes(audio_reply)
        except Exception:
            await websocket.send_json({"type": "status", "status": "speech_unavailable"})
        await websocket.close(code=1000)
    except WebSocketDisconnect:
        return
    except Exception as exc:
        log.warning("Voice %s failed (%s)", stage, type(exc).__name__)
        detail = {
            "transcription": "Не удалось распознать речь. Проверь ключ Zehn и качество записи.",
            "answer": "Не удалось получить ответ. Проверь выбранный AI-провайдер и активные источники.",
            "speech": "Текстовый ответ готов, но не удалось озвучить его.",
        }.get(stage, "Не удалось принять аудиозапись. Повтори попытку.")
        try:
            await websocket.send_json({"type": "error", "detail": detail})
            await websocket.close(code=1011)
        except Exception:
            return
