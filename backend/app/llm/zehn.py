import os
import threading
import time
from functools import lru_cache

import hashlib
import json
import math
import re

from dotenv import load_dotenv
from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI, RateLimitError

load_dotenv()

LLM_MODEL = os.getenv("ZEHN_LLM_MODEL", "glm-5.3-flash")
AI_MODE = os.getenv("AI_MODE", "auto").strip().lower()

PROVIDER_CONFIG = {
    "gemini": {"label": "Gemini", "key": "GEMINI_API_KEY", "base": "https://generativelanguage.googleapis.com/v1beta/openai/", "model_env": "GEMINI_MODEL", "model": "gemini-4-hydrogen"},
    "groq": {"label": "Groq", "key": "GROQ_API_KEY", "base": "https://api.groq.com/openai/v1", "model_env": "GROQ_MODEL", "model": "openai/gpt-oss-20b"},
    "openai": {"label": "OpenAI", "key": "OPENAI_API_KEY", "base": "https://api.openai.com/v1", "model_env": "OPENAI_MODEL", "model": "gpt-6-luna"},
    "zehn": {"label": "Zehn", "key": "ZEHN_API_KEY", "base_env": "ZEHN_BASE_URL", "base": "https://api.zehnmind.com/v1", "model_env": "ZEHN_LLM_MODEL", "model": "glm-5.3-flash"},
}


def _provider_key(provider: str) -> str:
    config = PROVIDER_CONFIG.get(provider)
    key = os.getenv(config["key"], "").strip() if config else ""
    if key.lower() in {"", "not-configured", "your_api_key", "replace-me", "changeme"}:
        return ""
    return key


def provider_status() -> list[dict[str, str | bool]]:
    return [{"id": "mock", "name": "Тестовый режим", "configured": True}] + [
        {"id": provider, "name": config["label"], "configured": bool(_provider_key(provider))}
        for provider, config in PROVIDER_CONFIG.items()
    ]


def validate_provider(provider: str | None) -> str:
    value = (provider or os.getenv("DEFAULT_AI_PROVIDER", "mock")).strip().lower()
    if value != "mock" and value not in PROVIDER_CONFIG:
        raise ValueError("Неизвестный AI-провайдер")
    if value != "mock" and not _provider_key(value):
        config = PROVIDER_CONFIG[value]
        raise ValueError(f"{config['label']} не настроен: добавь {config['key']} в локальную конфигурацию")
    return value


@lru_cache(maxsize=4)
def _provider_client(provider: str):
    config = PROVIDER_CONFIG[provider]
    base_url = os.getenv(config.get("base_env", ""), config["base"]) if config.get("base_env") else config["base"]
    return OpenAI(api_key=_provider_key(provider), base_url=base_url, timeout=600, max_retries=0)


def _provider_model(provider: str) -> str:
    config = PROVIDER_CONFIG[provider]
    return os.getenv(config["model_env"], config["model"]).strip()

client = OpenAI(
    base_url=os.getenv("ZEHN_BASE_URL", "https://api.zehnmind.com/v1"),
    # Keep API startup and health checks available when the optional provider is not configured.
    api_key=os.getenv("ZEHN_API_KEY", "not-configured"),
    timeout=600,
    max_retries=0,
)

_llm = threading.BoundedSemaphore(4)  # llm + embeddings + rerank
_stt = threading.BoundedSemaphore(4)
_tts = threading.BoundedSemaphore(4)


def _mock_embed(text: str) -> list[float]:
    """Stable 1024-dimensional token hash vectors for local RAG development."""
    vector = [0.0] * 1024
    for token in re.findall(r"[\w-]+", text.lower()):
        digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "little") % len(vector)
        vector[index] += 1.0 if digest[4] & 1 else -1.0
    norm = math.sqrt(sum(value * value for value in vector)) or 1.0
    return [value / norm for value in vector]


def _mock_artifact(prompt: str) -> str:
    excerpt = prompt.split("Sources:\n", 1)[-1][:500].strip()
    kind = "quiz" if "multiple-choice questions" in prompt.lower() else "audio" if "two-speaker" in prompt.lower() else "study"
    line = (excerpt.splitlines()[0] if excerpt else "Добавьте источник с текстом.")[:400]
    content = {"title": f"Mock {kind}", "lines": [{"sp": "Summary", "t": f"{line} [1]"}], "quiz": []}
    if kind == "quiz":
        content["quiz"] = [{"q": "Какой материал использован?", "opts": ["Загруженный источник", "Внешние данные", "Нет материала"], "ok": 0, "why": "Локальный mock-ответ использует предоставленный фрагмент."}]
    return json.dumps(content, ensure_ascii=False)


def _mock_chat(messages) -> str:
    joined = "\n".join(str(message.get("content", "")) for message in messages)
    if "Return valid JSON with keys title" in joined:
        return _mock_artifact(joined)
    matches = re.findall(
        r"\[(\d+)\]\s*\(([^)]+)\)\s*(.*?)(?=\n\n\[\d+\]\s*\(|\n\nВопрос:|$)",
        joined,
        re.S,
    )
    if not matches:
        return "Это демонстрационный AI-ответ. Добавьте обработанный источник, чтобы получить ответ с цитатой."
    excerpts = []
    for number, _filename, text in matches[:4]:
        excerpt = re.sub(r"\s+", " ", text).strip()
        if excerpt:
            excerpts.append(f"{excerpt[:280]} [{number}]")
    return "Демонстрационный обзор по фрагментам источника: " + " ".join(excerpts)


def _call(sem, fn, attempts=4):
    waits = [1, 2, 4]
    for attempt in range(attempts):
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
        if attempt == attempts - 1:
            raise RuntimeError("zehn api недоступен")
        time.sleep(wait)


def embed(texts):
    if AI_MODE == "mock" or not _provider_key("zehn"):
        return [_mock_embed(text) for text in texts]
    out = []
    for i in range(0, len(texts), 64):
        batch = texts[i:i + 64]
        r = _call(_llm, lambda: client.embeddings.create(model="zehn-embed", input=batch))
        out += [d.embedding for d in sorted(r.data, key=lambda d: d.index)]
    return out


def rerank(query, docs, top_n=5):
    if AI_MODE == "mock" or not _provider_key("zehn"):
        terms = set(re.findall(r"[\w-]+", query.lower()))
        scored = []
        for index, doc in enumerate(docs):
            words = set(re.findall(r"[\w-]+", doc.lower()))
            scored.append((index, len(terms & words) / max(1, len(terms))))
        return sorted(scored, key=lambda item: item[1], reverse=True)[:top_n]
    r = _call(_llm, lambda: client.post(
        "/rerank",
        body={"model": "zehn-rerank", "query": query, "documents": docs, "top_n": top_n},
        cast_to=object,
    ))
    return [(x["index"], x["relevance_score"]) for x in r["results"]]


def chat(messages, max_tokens=4096, provider=None, **kw):
    provider = validate_provider(provider)
    if provider == "mock":
        return _mock_chat(messages)
    client = _provider_client(provider)
    r = _call(_llm, lambda: client.chat.completions.create(
        model=_provider_model(provider), messages=messages, max_tokens=max_tokens, **kw
    ))
    return r.choices[0].message.content or ""


def _token_usage(messages, text, usage=None):
    """Return provider usage where available, otherwise a clearly marked estimate."""
    if usage is not None:
        prompt = getattr(usage, "prompt_tokens", None)
        completion = getattr(usage, "completion_tokens", None)
        total = getattr(usage, "total_tokens", None)
        if prompt is not None and completion is not None:
            return {"tokens_used": int(total if total is not None else prompt + completion), "tokens_estimated": False}
    prompt_chars = sum(len(str(message.get("content", ""))) for message in messages)
    estimated = max(0, (prompt_chars + 3) // 4) + max(0, (len(text) + 3) // 4)
    return {"tokens_used": estimated, "tokens_estimated": True}


def chat_with_usage(messages, max_tokens=4096, provider=None, **kw):
    provider = validate_provider(provider)
    if provider == "mock":
        text = _mock_chat(messages)
        return text, _token_usage(messages, text)
    client = _provider_client(provider)
    response = _call(_llm, lambda: client.chat.completions.create(
        model=_provider_model(provider), messages=messages, max_tokens=max_tokens, **kw
    ))
    text = response.choices[0].message.content or ""
    return text, _token_usage(messages, text, getattr(response, "usage", None))


def chat_stream(messages, max_tokens=4096, provider=None, usage_callback=None):
    """Yield model output incrementally while holding the shared concurrency slot."""
    provider = validate_provider(provider)
    if provider == "mock":
        text = _mock_chat(messages)
        for start in range(0, len(text), 32):
            yield text[start:start + 32]
        if usage_callback:
            usage_callback(_token_usage(messages, text))
        return
    with _llm:
        client = _provider_client(provider)
        stream = client.chat.completions.create(
            model=_provider_model(provider), messages=messages, max_tokens=max_tokens, stream=True,
            **({"stream_options": {"include_usage": True}} if provider == "openai" else {}),
        )
        output = []
        usage = None
        try:
            for event in stream:
                event_usage = getattr(event, "usage", None)
                if event_usage is not None:
                    usage = event_usage
                delta = event.choices[0].delta.content if event.choices else None
                if delta:
                    output.append(delta)
                    yield delta
        finally:
            stream.close()
        if usage_callback:
            usage_callback(_token_usage(messages, "".join(output), usage))


def transcribe(path, language="auto", timeout=180):
    if AI_MODE == "mock" or not _provider_key("zehn"):
        raise RuntimeError("Распознавание аудио отключено в локальном mock-режиме")
    with open(path, "rb") as f:
        data = f.read()
    name = os.path.basename(path)
    r = _call(_stt, lambda: client.audio.transcriptions.create(
        model="zehn-whisper",
        file=(name, data),
        language=language,
        response_format="verbose_json",
        timestamp_granularities=["segment"],
        timeout=timeout,
    ), attempts=1)
    return [{"text": s.text.strip(), "start": s.start, "end": s.end} for s in r.segments]


def speak(text, voice="default", fmt="mp3"):
    if AI_MODE == "mock" or not _provider_key("zehn"):
        raise RuntimeError("Синтез аудио отключён в локальном mock-режиме")
    r = _call(_tts, lambda: client.audio.speech.create(
        model="omnivoice", voice=voice, input=text[:4096], response_format=fmt
    ))
    return r.read()
