import glob
import os
import re
import subprocess
import tempfile
import time

from docx import Document
from pypdf import PdfReader
from sqlalchemy import delete
from sqlalchemy import select

from app.llm import zehn
from app.models.rag import Chunk, Source
from app.services.storage import local_copy

MAX_CHARS = 1000
PIECE_SECONDS = 240  # меньше 5 минут, как требует API
FFMPEG_TIMEOUT_SECONDS = 1800


class IngestionCancelled(Exception):
    pass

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


def _split_markdown(text):
    sections, headings, lines = [], [], []
    fenced = False

    def flush():
        body = "\n".join(lines).strip()
        if body:
            sections.append((" / ".join(part for part in headings if part), body))
        lines.clear()

    for line in text.splitlines():
        stripped = line.lstrip()
        if stripped.startswith(("```", "~~~")):
            fenced = not fenced
            lines.append(line)
            continue
        heading = re.match(r"^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$", line)
        if heading and not fenced:
            flush()
            level = len(heading.group(1))
            headings[:] = headings[:level - 1]
            headings.extend([""] * (level - len(headings)))
            headings[level - 1] = heading.group(2).strip()
            continue
        lines.append(line)
    flush()

    chunks = []
    for section, body in sections:
        for chunk in _split_text(body, None):
            if section:
                chunk["text"] = f"# {section}\n\n{chunk['text']}"
            chunk["page"] = len(chunks) + 1
            chunks.append(chunk)
    return chunks


def extract_doc(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        pages = [(i + 1, p.extract_text() or "") for i, p in enumerate(PdfReader(path).pages)]
    elif ext == ".docx":
        pages = [(None, "\n".join(p.text for p in Document(path).paragraphs))]
    elif ext == ".md":
        return _split_markdown(open(path, encoding="utf-8", errors="ignore").read())
    else:
        pages = [(None, open(path, encoding="utf-8", errors="ignore").read())]
    return [c for page, text in pages for c in _split_text(text, page)]


def extract_audio(path, should_cancel=None):
    with tempfile.TemporaryDirectory() as tmp:
        command = ["ffmpeg", "-y", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k",
                   "-f", "segment", "-segment_time", str(PIECE_SECONDS), "-reset_timestamps", "1",
                   os.path.join(tmp, "p_%03d.mp3")]
        log_path = os.path.join(tmp, "ffmpeg.log")
        with open(log_path, "wb") as log_file:
            process = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=log_file)
            deadline = time.monotonic() + FFMPEG_TIMEOUT_SECONDS
            while process.poll() is None:
                if should_cancel and should_cancel():
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
                    raise IngestionCancelled()
                if time.monotonic() >= deadline:
                    process.kill()
                    process.wait()
                    raise TimeoutError("FFmpeg не завершил подготовку аудио за 30 минут")
                time.sleep(0.5)
        if process.returncode:
            with open(log_path, "rb") as log_file:
                details = log_file.read()[-1500:].decode("utf-8", errors="replace").strip()
            raise RuntimeError(f"FFmpeg не смог обработать аудио: {details or 'неподдерживаемый или повреждённый файл'}")
        segment_paths = sorted(glob.glob(os.path.join(tmp, "p_*.mp3")))
        if not segment_paths:
            raise RuntimeError("FFmpeg не создал аудиосегменты: файл пустой или не содержит аудиодорожку")

        segs = []
        for i, path in enumerate(segment_paths):
            if should_cancel and should_cancel():
                raise IngestionCancelled()
            offset = i * PIECE_SECONDS
            if os.path.getsize(path) == 0:
                continue
            for s in zehn.transcribe(path):
                if should_cancel and should_cancel():
                    raise IngestionCancelled()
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
    if source is None:
        return False
    if source.status == "cancelled":
        return False
    source.status, source.error = "processing", None
    db.commit()

    def should_cancel():
        status = db.scalar(select(Source.status).where(Source.id == source_id))
        return status is None or status == "cancelled"

    try:
        with local_copy(source.path) as local_path:
            pieces = extract_audio(local_path, should_cancel) if source.kind == "audio" else extract_doc(local_path)
        if should_cancel():
            raise IngestionCancelled()
        if not pieces:
            raise ValueError("Не удалось извлечь текст")
        vectors = zehn.embed([p["text"] for p in pieces])
        if should_cancel():
            raise IngestionCancelled()

        db.execute(delete(Chunk).where(Chunk.source_id == source.id))
        db.add_all(
            Chunk(
                source_id=source.id, idx=i, text=p["text"], page=p.get("page"),
                start_s=p.get("start"), end_s=p.get("end"), embedding=v,
            )
            for i, (p, v) in enumerate(zip(pieces, vectors))
        )
        source.status = "ready"
    except IngestionCancelled:
        db.rollback()
        db.expire_all()
        source = db.get(Source, source_id)
        if source is not None:
            source.status, source.error = "cancelled", None
            db.commit()
        return False
    except Exception as e:
        db.rollback()
        db.expire_all()
        source = db.get(Source, source_id)
        if source is None:
            return False
        source.status, source.error = "failed", str(e)[:500]
    db.commit()
    return source is not None and source.status == "ready"
