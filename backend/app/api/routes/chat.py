import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.routes.notebooks import owned_notebook
from app.core.deps import get_current_user
from app.db.database import get_db
from app.models.rag import Chunk, Citation, Message, Source
from app.llm import zehn
from app.rag.search import answer, build_prompt, citation_payload, no_results_message, search
from app.validators import required_text

router = APIRouter(tags=["chat"])
log = logging.getLogger(__name__)


def _request_provider(request: Request) -> str:
    try:
        return zehn.validate_provider(request.headers.get("x-ai-provider"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _request_language(request: Request) -> str | None:
    language = request.headers.get("x-user-language", "").lower()
    return language if language in {"ru", "en", "uz"} else None


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=8000)
    via_voice: bool = False

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        return required_text(value)


def _recent_history(db: Session, notebook_id: int) -> list[dict[str, str]]:
    rows = db.scalars(
        select(Message).where(Message.notebook_id == notebook_id)
        .order_by(Message.created_at.desc()).limit(8)
    ).all()
    return [
        {"role": "assistant" if row.role == "assistant" else "user", "content": row.text[-1200:]}
        for row in reversed(rows)
    ]


def _store_turn(db: Session, notebook_id: int, question: str, answer_text: str, citations: list[dict], via_voice: bool, usage: dict | None = None):
    usage = usage or {"tokens_used": 0, "tokens_estimated": True}
    user_message = Message(notebook_id=notebook_id, role="user", text=question, via_voice=via_voice)
    assistant_message = Message(
        notebook_id=notebook_id, role="assistant", text=answer_text,
        evidence="grounded" if citations else "insufficient",
        tokens_used=usage.get("tokens_used", 0), tokens_estimated=usage.get("tokens_estimated", True),
    )
    db.add_all([user_message, assistant_message])
    db.flush()
    for citation in citations:
        db.add(Citation(
            message_id=assistant_message.id, source_id=citation["source_id"], chunk_id=citation["chunk_id"],
            marker=citation["n"], quote=citation["excerpt"], page=citation["page"],
            start_s=citation["start_s"], end_s=citation["end_s"],
        ))
    db.commit()
    return {"user_message_id": str(user_message.id), "message_id": str(assistant_message.id), **usage}


@router.get("/notebooks/{notebook_id}/messages")
def list_messages(notebook_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    owned_notebook(db, notebook_id, user.id)
    messages = db.scalars(
        select(Message).where(Message.notebook_id == notebook_id).order_by(Message.created_at, Message.id)
    ).all()
    result = []
    for message in messages:
        citations = db.scalars(select(Citation).where(Citation.message_id == message.id).order_by(Citation.marker)).all()
        cite_rows = []
        for c in citations:
            source = db.get(Source, c.source_id) if c.source_id is not None else None
            chunk = db.get(Chunk, c.chunk_id) if c.chunk_id is not None else None
            cite_rows.append({"n": c.marker, "source_id": c.source_id, "chunk_id": c.chunk_id,
                              "chunk_idx": chunk.idx if chunk else None,
                              "filename": source.filename if source else None, "quote": c.quote,
                              "page": c.page, "start_s": c.start_s, "end_s": c.end_s})
        result.append({
            "id": str(message.id), "role": message.role, "text": message.text,
            "via_voice": message.via_voice, "evidence": message.evidence,
            "tokens_used": message.tokens_used, "tokens_estimated": message.tokens_estimated,
            "citations": cite_rows,
        })
    return result


@router.post("/notebooks/{notebook_id}/ask")
def ask_notebook(
    notebook_id: int,
    payload: AskRequest,
    request: Request,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    owned_notebook(db, notebook_id, user.id)
    history = _recent_history(db, notebook_id)
    answer_data = answer(db, notebook_id, user.id, payload.question.strip(), history=history,
                         provider=_request_provider(request), preferred_language=_request_language(request))
    message_ids = _store_turn(db, notebook_id, payload.question.strip(), answer_data["answer"], answer_data["citations"], payload.via_voice, answer_data.get("usage"))
    return {
        **message_ids,
        **answer_data,
    }


@router.post("/notebooks/{notebook_id}/ask/stream")
def stream_ask(
    notebook_id: int, payload: AskRequest, request: Request, db: Session = Depends(get_db), user=Depends(get_current_user)
):
    owned_notebook(db, notebook_id, user.id)
    history = _recent_history(db, notebook_id)
    question = payload.question.strip()
    provider = _request_provider(request)
    preferred_language = _request_language(request)
    hits = search(db, notebook_id, user.id, question, history=history)

    def events():
        text = ""
        usage = {"tokens_used": 0, "tokens_estimated": True}
        try:
            if hits:
                def capture_usage(value):
                    usage.update(value)
                for token in zehn.chat_stream(build_prompt(hits, question, history, preferred_language), provider=provider, usage_callback=capture_usage):
                    text += token
                    yield "event: token\ndata: " + json.dumps({"text": token}, ensure_ascii=False) + "\n\n"
                citations = citation_payload(text, hits)
            else:
                text = no_results_message(question, preferred_language)
                citations = []
                yield "event: token\ndata: " + json.dumps({"text": text}, ensure_ascii=False) + "\n\n"
            ids = _store_turn(db, notebook_id, question, text, citations, payload.via_voice, usage)
            yield "event: done\ndata: " + json.dumps({**ids, "answer": text, "citations": citations}, ensure_ascii=False) + "\n\n"
        except Exception as exc:
            db.rollback()
            log.warning("AI stream failed (%s)", type(exc).__name__)
            yield "event: error\ndata: " + json.dumps({"detail": f"AI-провайдер не ответил ({type(exc).__name__}). Проверь выбранный провайдер и его ключ."}, ensure_ascii=False) + "\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={
        "Cache-Control": "no-cache", "X-Accel-Buffering": "no",
    })
