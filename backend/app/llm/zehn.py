import os
import threading
import time

from dotenv import load_dotenv
from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI, RateLimitError

load_dotenv()

LLM_MODEL = os.getenv("ZEHN_LLM_MODEL", "glm-5.3-flash")

client = OpenAI(
    base_url=os.getenv("ZEHN_BASE_URL", "https://api.zehnmind.com/v1"),
    api_key=os.environ["ZEHN_API_KEY"],
    timeout=600,
    max_retries=0,
)

_llm = threading.BoundedSemaphore(4)  # llm + embeddings + rerank
_stt = threading.BoundedSemaphore(4)
_tts = threading.BoundedSemaphore(4)


def _call(sem, fn):
    waits = [1, 2, 4]
    for attempt in range(4):
        try:
            with sem:
                return fn()
        except RateLimitError as e:
            wait = int(e.response.headers.get("Retry-After", 5))
        except (APITimeoutError, APIConnectionError):
            wait = waits[min(attempt, 2)]
        except APIStatusError as e:
            if e.status_code not in (503, 504):
                raise
            wait = waits[min(attempt, 2)]
        if attempt == 3:
            raise RuntimeError("zehn api недоступен")
        time.sleep(wait)


def embed(texts):
    out = []
    for i in range(0, len(texts), 64):
        batch = texts[i:i + 64]
        r = _call(_llm, lambda: client.embeddings.create(model="zehn-embed", input=batch))
        out += [d.embedding for d in sorted(r.data, key=lambda d: d.index)]
    return out


def rerank(query, docs, top_n=5):
    r = _call(_llm, lambda: client.post(
        "/rerank",
        body={"model": "zehn-rerank", "query": query, "documents": docs, "top_n": top_n},
        cast_to=object,
    ))
    return [(x["index"], x["relevance_score"]) for x in r["results"]]


def chat(messages, max_tokens=2048, **kw):
    r = _call(_llm, lambda: client.chat.completions.create(
        model=LLM_MODEL, messages=messages, max_tokens=max_tokens, **kw
    ))
    return r.choices[0].message.content or ""


def transcribe(path, language="auto"):
    with open(path, "rb") as f:
        data = f.read()
    name = os.path.basename(path)
    r = _call(_stt, lambda: client.audio.transcriptions.create(
        model="zehn-whisper",
        file=(name, data),
        language=language,
        response_format="verbose_json",
        timestamp_granularities=["segment"],
    ))
    return [{"text": s.text.strip(), "start": s.start, "end": s.end} for s in r.segments]


def speak(text, voice="default", fmt="mp3"):
    r = _call(_tts, lambda: client.audio.speech.create(
        model="omnivoice", voice=voice, input=text[:4096], response_format=fmt
    ))
    return r.read()
