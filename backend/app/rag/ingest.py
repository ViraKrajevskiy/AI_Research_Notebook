import os
import subprocess
import tempfile

from docx import Document
from pypdf import PdfReader
from sqlalchemy import delete

from app.llm import zehn
from app.models.rag import Chunk, Source

MAX_CHARS = 1000
PIECE_SECONDS = 240  # меньше 5 минут, как требует API

def _split_text(text, page):
    out, buf = [], ""
    for para in text.split("\n"):
        para = para.strip()
        if not para:
            continue
        while len(para) > MAX_CHARS:
            out.append({"text": para[:MAX_CHARS], "page": page})
            para = para[MAX_CHARS - 100:]
        if len(buf) + len(para) > MAX_CHARS and buf:
            out.append({"text": buf, "page": page})
            buf = ""
        buf = f"{buf}\n{para}".strip()
    if buf:
        out.append({"text": buf, "page": page})
    return out


def extract_doc(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        pages = [(i + 1, p.extract_text() or "") for i, p in enumerate(PdfReader(path).pages)]
    elif ext == ".docx":
        pages = [(None, "\n".join(p.text for p in Document(path).paragraphs))]
    else:
        pages = [(None, open(path, encoding="utf-8", errors="ignore").read())]
    return [c for page, text in pages for c in _split_text(text, page)]


def extract_audio(path):
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(
            ["ffmpeg", "-y", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k",
             "-f", "segment", "-segment_time", str(PIECE_SECONDS), "-reset_timestamps", "1",
             os.path.join(tmp, "p_%03d.mp3")],
            check=True, capture_output=True,
        )
        segs = []
        for i, name in enumerate(sorted(os.listdir(tmp))):
            offset = i * PIECE_SECONDS
            for s in zehn.transcribe(os.path.join(tmp, name)):
                segs.append({**s, "start": s["start"] + offset, "end": s["end"] + offset})

    chunks, cur = [], None
    for s in segs:
        if cur and len(cur["text"]) + len(s["text"]) < MAX_CHARS:
            cur["text"] += " " + s["text"]
            cur["end"] = s["end"]
        else:
            if cur:
                chunks.append(cur)
            cur = dict(s)
    if cur:
        chunks.append(cur)
    return chunks


def ingest(db, source_id):
    source = db.get(Source, source_id)
    source.status, source.error = "processing", None
    db.commit()
    try:
        pieces = extract_audio(source.path) if source.kind == "audio" else extract_doc(source.path)
        if not pieces:
            raise ValueError("Не удалось извлечь текст")
        vectors = zehn.embed([p["text"] for p in pieces])

        db.execute(delete(Chunk).where(Chunk.source_id == source.id))
        db.add_all(
            Chunk(
                source_id=source.id, idx=i, text=p["text"], page=p.get("page"),
                start_s=p.get("start"), end_s=p.get("end"), embedding=v,
            )
            for i, (p, v) in enumerate(zip(pieces, vectors))
        )
        source.status = "ready"
    except Exception as e:
        db.rollback()
        source = db.get(Source, source_id)
        source.status, source.error = "failed", str(e)[:500]
    db.commit()
