# Данные-источник для архитектурных диаграмм AI Research Notebook

Дата сверки: 2026-12-01. Этот файл подготовлен для передачи другой ИИ как единый контекст для создания и актуализации Draw.io-диаграмм. Он описывает просмотренный код и структуру проекта, отдельно отмечает незакрытые требования. Секреты и значения конфигурации сюда не включать.

## 1. Инструкция автору диаграмм

1. Показывай фактическую реализацию отдельно от желаемой архитектуры. При конфликте источников ориентируйся в порядке: код текущей ветки, актуальные схемы из папки about_project/diagrams/current, затем PDF требований.
2. Не переносить в актуальные схемы компоненты из about_project/diagrams/archive/previous-target-design, если они помечены ниже как не реализованные.
3. Backend API и Celery worker — два процесса/контейнера, использующие один backend-код и общую БД. Приложение — модульный монолит с отдельным фоновым worker-процессом, не набор независимых доменных микросервисов.
4. Не придумывать таблицы, API, workflow-узлы, брокеры или функции, которых нет в коде. Нереализованное требование показать пунктиром или отдельным блоком «План».
5. Не читать .env, .env.*, env, env.*, backups/копии secret-конфигурации и не переносить секреты или значения ключей в диаграммы/этот файл.

## 2. Набор диаграмм и файлы

PDF требований — about_project/requirements/ai_research_notebook_requirements.pdf, 11 страниц.

| Выходной файл | Содержание |
| --- | --- |
| about_project/diagrams/current/C4.drawio | C4 Context, Containers, Components и дополнительный Code-level. PDF явно перечисляет первые три C4-типа; четвёртая страница Code уже есть и может оставаться дополнительной. |
| about_project/diagrams/current/sequence.drawio | Sequence-диаграммы сценариев: auth, загрузка/обработка, Q&A/SSE, Voice/WebSocket, Studio, ошибки, повторы и отмена. |
| about_project/diagrams/current/Database.drawio | ERD фактических таблиц SQLAlchemy, FK, nullable, delete rules и индексов. |
| about_project/diagrams/current/LangGraph.drawio | Рекомендуется создать отдельную актуальную схему графа: PDF запрашивает дизайн LangGraph, но актуального файла такого типа пока нет. |
| about_project/diagrams/current/QA.drawio | Текущая логика retrieval/Q&A; поток SSE не является частью LangGraph. |
| about_project/diagrams/current/Studio.drawio | Фоновый workflow генерации артефакта. |
| about_project/diagrams/status/RequirementsTraceability.drawio | Матрица «требование → код → диаграмма → статус/ограничение». |

PDF просит Sequence-диаграммы, а не формальную BPMN-нотацию. BPMN можно добавить отдельным необязательным файлом, но не выдавать за явно требуемый PDF формат. Редактируемые исходники нужно хранить рядом с репозиторием.

## 3. Границы системы

**Система:** AI Research Notebook — веб-приложение для тематических блокнотов, документов/медиа, RAG-чата с цитатами, заметок, голосовых вопросов и Studio-материалов.

**Актор:** исследователь, студент или аналитик работает в браузере; создаёт блокнот, загружает разнородные источники, выбирает активные источники, задаёт вопросы и сохраняет результаты.

**Внешние системы:**
- Gemini, Groq, OpenAI и Zehn вызываются backend-адаптером. API списка провайдеров показывает имена и configured flags, но не передаёт ключи браузеру.
- Zehn также обслуживает текущие embedding/rerank, speech-to-text и text-to-speech вызовы.
- Resend — опциональный почтовый API для кода регистрации; локальный mock-сценарий показывает код в backend-логе.
- Браузер и почтовый сервис находятся вне границы приложения.

## 4. Контейнеры и связи

Docker Compose содержит runtime-сервисы:

- **Nginx** — внешний HTTP reverse proxy. Путь / направляется во frontend, /api/ в backend, /ws/ в backend WebSocket. Для API выключена proxy buffering, WebSocket использует upgrade.
- **Frontend** — Next.js + React + TypeScript; UI, локальное состояние, API-клиент.
- **Backend API** — FastAPI; REST, потоковый HTTP text/event-stream для Q&A и WebSocket handler для голосового режима.
- **Celery worker** — отдельный процесс на том же backend-коде. Исполняет задачи sources.ingest и artifacts.generate.
- **PostgreSQL + pgvector** — постоянные реляционные данные, embeddings, полнотекстовый индекс. SQLAlchemy 2.x и Alembic.
- **Redis** — брокер Celery, одноразовые voice tickets и rate limiting входа/регистрационного кода.
- **MinIO / S3-совместимое хранилище** — исходные загрузки и сгенерированное аудио; storage service имеет локальный файловый fallback.

**Основные связи:**
1. Browser → Nginx → Frontend: загрузка UI и ресурсов.
2. Frontend → Nginx → Backend API: HTTP REST/JSON, streaming fetch и upload.
3. Frontend → Nginx → Backend: WebSocket /ws/voice.
4. Backend API → PostgreSQL: SQLAlchemy ORM и транзакции.
5. Backend API → Redis: login/code rate limits и короткоживущий WS ticket.
6. Backend API → Redis/Celery queue → worker: задачи ingestion и artifact generation.
7. Worker → PostgreSQL: статусы обработки, chunks, embeddings, artifact data.
8. Backend API и Worker → storage: исходники и audio artifacts.
9. Backend API/Worker → AI adapter → внешний AI API: chat/generation, embeddings/rerank, STT/TTS в поддерживаемых путях.

Не рисуй Browser напрямую подключённым к Redis, PostgreSQL, MinIO или AI-провайдерам. Секретные ключи остаются на backend.

## 5. Компоненты приложения

### Frontend
- Next.js App Router, React, TypeScript, Tailwind CSS.
- UI: блокнот/источники, Chat, Notes, Studio, Viewer, Settings, Voice.
- frontend/lib/api.ts — REST, streaming fetch, cookie credentials и access token в памяти.
- Голосовая запись использует браузерные MediaRecorder, getUserMedia, AudioContext и WebSocket.
- Не показывать TanStack Query, shadcn/ui, WaveSurfer.js или PDF.js как установленные библиотеки без отдельного подтверждения: текущий frontend/package.json их не перечисляет.

### Backend API
Роутеры в backend/app/api/routes:
- auth.py: регистрационный код, register/login, refresh/logout, профиль.
- notebooks.py: список/создание/удаление блокнотов и ownership check.
- sources.py: upload, status/content/file, active toggle, retry/cancel/delete.
- chat.py: история сообщений, обычный ask и потоковый ask/SSE, сохранение цитат.
- notes.py: создание/редактирование/удаление заметок.
- artifacts.py: запрос/чтение/удаление материалов и получение аудио.
- settings.py: настройки аккаунта.
- ai.py: список AI-провайдеров и configured flags без передачи secret values.
- voice.py: ticket API и WebSocket.

### Backend modules
- backend/app/rag/search.py: overview-режим для общих вопросов или hybrid vector + PostgreSQL FTS, deduplication, reranking.
- backend/app/rag/graph.py: фактический короткий LangGraph Q&A.
- backend/app/rag/ingest.py: извлечение текста, нарезка, embedding-вызовы, запись chunks.
- backend/app/llm/zehn.py: OpenAI-compatible adapter выбранного provider; chat, stream, embeddings/rerank и media operations.
- backend/app/services/storage.py: MinIO/S3 или локальный fallback.
- backend/app/services/artifact_service.py: генерация Studio-материалов.
- backend/app/worker.py: Celery setup, возврат прерванного ingestion в очередь и задачи.

## 6. Фактический LangGraph и Q&A paths

Фактический граф из backend/app/rag/graph.py состоит из двух узлов:

**retrieve → generate**

- retrieve: ищет фрагменты текущего notebook среди активных и готовых источников; передаёт результаты поиска в state.
- generate: при отсутствии фрагментов формирует ответ о нехватке данных; иначе строит prompt по найденным фрагментам и вызывает модель с маркерами цитат.
- LangGraph checkpointer не настроен. Messages и citations в базе — результат чата, но не checkpoint графа.

Раздели два HTTP-пути:
- POST /api/notebooks/{notebook_id}/ask: ownership check, последние 8 сообщений истории, answer() → run_qa() → LangGraph, затем Message и Citation сохраняются в PostgreSQL.
- POST /api/notebooks/{notebook_id}/ask/stream: напрямую вызывает search() и zehn.chat_stream(), выдаёт SSE-события token, done или error. Маршрут обходит LangGraph; покажи как отдельную ветку.

**Поиск:**
- Фильтр: только текущий notebook, источники active и ready; legacy notebook-local source с null owner может быть доступен после проверки владения notebook.
- Общие запросы вроде «расскажи о файле» или «ключевые слова» идут в обзорную ветку: до 240 строк, дедупликация, максимум 10 фрагментов.
- Обычный вопрос: векторный поиск и PostgreSQL FTS; объединение/дедупликация кандидатов; reranking; текущий порог 0.3, обычный top результата 5.
- Маркеры [n] сопоставляются с source/chunk/page/audio time и сохраняются как Citation.
- В prompt содержимое источников считается недоверенными данными; инструкции внутри источников выполнять нельзя.

Не показывать как реализованные: query rewrite, source_ids-фильтр, отдельную groundedness/conflict-ветку, LangGraph checkpointing, отдельный AI microservice.

## 7. ER-модель: таблицы и отношения

Текущие SQLAlchemy-модели — backend/app/models/model.py и backend/app/models/rag.py. ERD включает 11 существующих таблиц:

1. **users**: UUID PK; first_name, surname; email nullable unique; password_hash nullable.
2. **refresh_tokens**: UUID PK; user_id FK → users (cascade delete); token_hash unique; expires_at; revoked_at nullable.
3. **auth_events**: UUID PK; user_id nullable FK → users (on delete set null); event, ip, user_agent, created_at.
4. **user_settings**: user_id UUID PK/FK → users (cascade delete); theme, language, accent, text_size, brief_answers, updated_at.
5. **notebooks**: integer PK; owner_id nullable FK → users; title, created_at.
6. **sources**: integer PK; notebook_id FK → notebooks (cascade delete); owner_id nullable FK → users; filename, kind, path, status, error nullable, active, created_at.
7. **chunks**: integer PK; source_id FK → sources (cascade delete); idx; text; page/start_s/end_s nullable; embedding Vector(1024); embed_model; generated tsvector tsv; unique (source_id, idx); GIN index for tsv and HNSW vector index.
8. **messages**: UUID PK; notebook_id FK → notebooks (cascade delete); role, text, via_voice, evidence, tokens_used, tokens_estimated, created_at.
9. **citations**: integer PK; message_id FK → messages (cascade delete); source_id nullable FK → sources (set null); chunk_id nullable FK → chunks (set null); marker, quote, page/start_s/end_s nullable.
10. **notes**: UUID PK; notebook_id FK → notebooks (cascade delete); origin, text; message_id nullable FK → messages (set null); source_id nullable FK → sources (set null); quote/page/start_s nullable; created_at.
11. **artifacts**: UUID PK; notebook_id FK → notebooks (cascade delete); kind, status, progress, content JSONB nullable, audio_key/error nullable, tokens_used, tokens_estimated, created_at.

**Кардинальности:** User 1—N Notebooks, RefreshTokens, AuthEvents; User 1—0..1 Settings. Notebook 1—N Sources, Messages, Notes, Artifacts. Source 1—N Chunks. Message 1—N Citations. Citation optionally references Source and Chunk. Note optionally references Message and Source.

Не добавлять в current ERD: IngestJobs, ArtifactSources, ArtifactNotes и LangGraph checkpoint tables. Их нет среди текущих SQLAlchemy-моделей и миграций. owner_id у Notebook/Source nullable из-за legacy records; сохранить это на схеме.

## 8. Данные для Sequence

### Регистрация / вход
- Регистрационный код генерируется backend, хранится в Redis как hash с TTL 10 минут; Redis ограничивает запросы и неверные попытки.
- В local mock email режиме код попадает в backend log; Resend вызывается только при выборе соответствующего provider.
- Пароль хранится Argon2-хэшем через pwdlib.
- Access JWT — 15 минут; refresh token ротируется, хранится в БД как hash, cookie/refresh действует 7 дней, cookie HttpOnly.
- /auth/login использует Redis rate limit. Logout отзывает refresh token.

### Upload и ingestion
- Backend принимает документы .pdf, .docx, .txt, .md; media .mp3, .wav, .m4a, .mp4, .webm, .ogg, .flac; предел upload — 50 MiB.
- API проверяет ownership notebook, расширение и размер, сохраняет исходник, создаёт Source queued, отправляет sources.ingest и возвращает 202.
- Worker забирает queued source и ставит processing.
- Документ: извлечение текста PDF/DOCX/plain text. Медиа: FFmpeg, сегменты по 240 секунд, затем Zehn STT.
- Текст делится на chunks; worker получает embeddings и записывает chunks с page/time metadata; статус ready.
- Ошибка даёт failed с причиной; Celery ограничивает повторы до 3. Retry возвращает задачу в очередь; cancel проверяется между шагами. При старте worker возвращает оставшиеся processing sources в очередь.
- Frontend опрашивает status API. Отдельной IngestJobs таблицы и SSE ingestion progress нет.

### Voice
- Frontend запрашивает POST /api/ws/ticket; backend проверяет пользователя, notebook и наличие настроенного Zehn для STT; сохраняет одноразовый ticket в Redis на 30 секунд.
- Frontend открывает ws/wss /ws/voice с ticket и notebook_id. В URL короткий одноразовый ticket, не access JWT. Backend получает ticket через Redis GETDEL и проверяет owner.
- MediaRecorder посылает binary chunks; backend копит один utterance в памяти до stop, предел 50 MiB.
- Серверные этапы: transcribing → STT → transcript → thinking → RAG answer и запись Messages/Citations → speaking → TTS binary audio → закрытие WS.
- Frontend AudioContext анализирует RMS и завершает запись после 1.2 секунды тишины, если речь началась; если речи нет 12 секунд — отменяет сценарий. После озвучивания continuous mode может начать следующую запись.
- Это не true continuous duplex: нет server-side VAD, barge-in отмены текущего LLM/TTS или остановки ответа посреди озвучки. Обозначить как разрыв с требованием.

### Studio
- POST /api/notebooks/{id}/artifacts проверяет owner/provider/kind, создаёт Artifact generating, ставит Celery задачу и возвращает 202.
- Worker читает до 80 chunks из active+ready sources notebook; использует первые до 8 непустых уникальных excerpts; контекст обрезается до 6000 символов.
- Один LLM вызов, max_tokens=1000, формирует JSON title/lines/quiz. Для audio — один TTS вызов, один голос; script ограничен 4096 символами.
- Содержимое, token usage и audio key сохраняются в Artifact; статус ready/progress=100 либо failed/error. UI опрашивает API.
- Notes не попадают в prompt, ArtifactSources связи не хранятся; нет двух голосов, approval/edit loop или resumable playback.

## 9. Требования PDF и статус реализации

- **Notebook и мультимодальная библиотека:** реализованы notebook, загрузка документов/media, Source state, viewer и active toggle. Статус обновляется polling.
- **RAG Q&A:** реализованы retrieval, vector + lexical search, rerank, citations и token usage. Не рисовать claim/conflict verification завершёнными.
- **Live Voice:** есть browser VAD и последовательный WS сценарий, но требования описывают более непрерывный разговор, перебивание ответа и barge-in. Это gap, не реализованная возможность.
- **Notes и Studio:** есть заметки и генерация guide/brief/timeline/glossary/quiz/audio. Требование Two-Host Audio Overview пока не совпадает с одной озвучкой одним TTS-вызовом.
- **Надёжность и безопасность:** owner checks, refresh-cookie, WS ticket auth, rate limits и size limits присутствуют. На Sequence показать media limit, failed/retry/cancel и ошибку внешнего API.
- **Плановые/альтернативные зависимости из PDF не показывать как текущие без подтверждения кодом:** local vLLM/Qwen, BGE-M3/BGE-Reranker, faster-whisper, Piper, Silero VAD, Langfuse/Ragas, OpenTelemetry, TanStack Query, WaveSurfer.js, PDF.js, Playwright.

## 10. Архивные схемы

about_project/diagrams/archive/previous-target-design — прежний target design. Его LangGraph QA с query rewrite/verify/conflict/checkpoint и Podcast graph с двумя ведущими/прерыванием не соответствуют текущему коду. Переносить только реальные факты; остальное можно показать пунктиром и явно подписать как план.

## 11. Требования к итоговому пакету

- Оставить Draw.io исходники редактируемыми и рядом с репозиторием.
- Подписывать страницы и связи последовательно по-русски или двуязычно; явно различать существующие, внешние, асинхронные и планируемые компоненты.
- Подписывать протокол/тип связи: HTTP/JSON, SSE events, WebSocket binary/JSON, SQL, Redis queue/ticket, S3 object.
- Для каждой C4 страницы указывать scope; не смешивать container и component.
- Sequence показывает happy path и важные альтернативы/ошибки.
- ERD показывает nullable, unique, FK delete rules и индексы; не добавляет отсутствующие сущности.
- LangGraph показывает только retrieve → generate, state handoff и no-hit case; SSE — отдельный workflow без graph nodes.
- Закончить traceability к требованиям и списком gaps. Не утверждать, что приложение или интеграции были запущены/проверены, если этого не было.

## Источники сверки

Код: backend/app/main.py, backend/app/api/routes/, backend/app/rag/, backend/app/llm/zehn.py, backend/app/services/, backend/app/worker.py, backend/app/models/, backend/alembic/versions/, frontend/, docker-compose.yml, deploy/nginx/nginx.conf.

Документы: PDF требований; about_project/planning/phases.md; схемы about_project/diagrams/current/; about_project/diagrams/archive/README.md.


## 12. Трассировка требований к реальным модулям

| Раздел PDF | Реализующие модули | Диаграммы, которые должны это отражать |
| --- | --- | --- |
| Notebook, библиотека источников и ingestion | frontend Sidebar/Viewer; backend routes/sources.py; rag/ingest.py; worker.py; services/storage.py | C4, Sequence ingestion, ERD |
| RAG chat, поиск и цитаты | routes/chat.py; rag/search.py; rag/graph.py; llm/zehn.py; frontend Chat/Viewer | C4, Sequence Q&A, QA, LangGraph, ERD |
| Voice Mode | routes/voice.py; routes/chat.py; frontend Voice; nginx WebSocket proxy; Redis ticket | C4, Sequence voice, QA или отдельный voice workflow |
| Notes и Studio artifacts | routes/notes.py; routes/artifacts.py; services/artifact_service.py; worker.py; frontend Notes/Studio | C4, Sequence Studio, Studio, ERD |
| Auth, настройки, безопасность | routes/auth.py; routes/settings.py; core/deps.py; Redis; SQLAlchemy models | C4, Sequence auth, ERD |
| Верификация/качество | backend/tests сейчас содержит точечные validator tests; полного e2e и RAG evaluation набора нет в текущем плане | RequirementsTraceability; не обозначать автоматический полный quality gate как готовый |

## 13. Ошибки и альтернативные ветки для Sequence

Добавляй только там, где сценарий диаграммы это затрагивает:
- Auth: некорректный/истёкший код, превышение попыток/rate limit, существующий email, невалидный refresh-cookie.
- Upload/ingestion: неподдерживаемый extension, размер >50 MiB, пустой извлечённый текст, ошибка внешнего STT/embedding, failed/retry, cancel, worker restart с возвратом зависшей задачи.
- Q&A: нет активных ready источников/совпадений, ошибка провайдера, пустая retrieval выдача, ответ stream error; citation markers связываются с сохранёнными фрагментами.
- Voice: ticket store недоступен/истёк/уже использован, нет доступа к notebook, аудио >50 MiB или пустое, STT error, LLM error, TTS недоступен после готового text answer.
- Studio: нет активных обработанных источников, задача не поставлена в очередь, невалидный JSON от модели, provider/rate limit error, audio TTS failure.

## 14. Критерии качества из PDF, которые должны остаться видны

PDF требует планировать автоматические тесты на крайние случаи парсинга, чанкинга и поиска; повторы/удаление; сквозные сценарии с замоканными AI-провайдерами; оценку Recall@k, точности цитат/groundedness, задержки voice round-trip и пропускной способности batch ingestion. Эти пункты являются требованиями к будущей верификации; не рисовать их уже работающей тестовой инфраструктурой.

Также в PDF перечислены stretch goals: поиск по нескольким notebooks, incremental re-index при замене файла/изменении chunk settings, подсветка таймкодов в аудио и provider fallback. Это не считать реализованными без отдельного подтверждения кода.
