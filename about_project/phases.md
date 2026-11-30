# Этапы реализации AI Research Notebook

Статус ниже описывает кодовую готовность. Полный запуск интеграционного стека и его проверка на внешнем inference-сервисе ещё не выполнялись.

## Этап 1. Основа и хранение — реализовано в коде

- FastAPI, SQLAlchemy 2.x, PostgreSQL, Alembic, pgvector, HNSW и GIN full-text index.
- Docker Compose: PostgreSQL, Redis, API, Celery worker, Next.js, Nginx и S3-совместимое хранилище.
- UUID-пользователи, блокноты, источники, сообщения, цитаты, заметки и материалы.

## Этап 2. Доступ и основные сценарии UI — реализовано в коде

- Регистрация, вход, Argon2, access JWT на 15 минут, rotating refresh-cookie на 7 дней и logout/revocation.
- Создание блокнота, загрузка документов и аудио, состояние ingestion, включение/выключение источников.
- RAG Q&A с семантическим и текстовым поиском, reranking, источниками цитат и SSE.
- Серверные заметки и генерация guide, brief, timeline, glossary, quiz и audio overview.

## Этап 3. Голос — базовый сценарий реализован

- Одноразовый Redis ticket и WebSocket без передачи JWT в URL.
- Запись в браузере, распознавание через текущий inference provider, ответ по источникам и синтез аудио.
- Осталось перейти на локальные faster-whisper/Piper и добавить Silero VAD и непрерывный двусторонний режим.

## Этап 4. Плановая AI-архитектура — частично реализовано

- LangGraph для retrieval/generation Q&A реализован; PostgreSQL checkpointing и LangGraph для Studio ещё не подключены.
- Переключение генеративного провайдера Gemini/Groq/OpenAI/Zehn подключено к чату, потоковым ответам, голосовым ответам и Studio; список показывает только наличие ключа, значения остаются на backend.
- Локальные vLLM/Qwen, BGE-M3 и BGE-Reranker вместо текущего OpenAI-compatible provider.
- Langfuse и Ragas, набор воспроизводимых оценочных вопросов для Recall@k и groundedness.

## Этап 5. Завершение и релиз — не реализовано

- Pytest/HTTPX и один Playwright e2e для авторизации, загрузки, обработки, Q&A, цитирования и Studio.
- TanStack Query для cache/invalidation-состояния API и связка front-end компонентов на серверные данные без оставшихся mock-flow.
- Восстановление пароля, production-настройки секретов, HTTPS и проверка полной сборки/миграций в чистом окружении.
- Настройки аккаунта (язык, тема, акцент, размер текста и краткость ответов) и редактирование имени профиля сохраняются через API.
- Два отдельных голоса для двухведущего Audio Overview и локальный inference fallback при недоступности основного сервиса.
