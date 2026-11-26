
Слой	Выбор	Почему
API и сервер реального времени	FastAPI + WebSockets + SSE	WebSocket для голоса, SSE для стрима ответов чата
Валидация и ORM	Pydantic + SQLAlchemy 2.x	Pydantic для схем API, SQLAlchemy для таблиц
Хранение и миграции	PostgreSQL + Alembic	Alembic нужен и для индексов HNSW и GIN
Векторный поиск	pgvector	В той же БД, проще удалять без «мусора»
Объектное хранилище	MinIO	S3-совместимое, легко в Docker
Асинхронные задачи и брокер	Celery	Ретраи и лимиты из коробки
Кеш и координация	Redis	Брокер Celery и pub/sub для статусов
Обработка медиа	FFmpeg + Silero VAD	Конвертация аудио и определение речи
Контейнеры и прокси	Docker Compose + Nginx	Всё поднимается одной командой
Тестирование	Pytest + HTTPX (+ Playwright для одного e2e)	Тесты без платных API

Компоненты ИИ (бесплатные)

Слой	Выбор
Оркестрация	LangGraph
Языковая модель	vLLM с Qwen3-8B
Эмбеддинги	BGE-M3
Реранкинг	BGE-Reranker
Распознавание речи	faster-whisper
Синтез речи	Piper
Наблюдаемость и оценка	Langfuse + Ragas

Фронтенд

Слой	Выбор
Фреймворк	Next.js + TypeScript
Стили и UI	Tailwind CSS + shadcn/ui
Данные	TanStack Query
Аудио и документы	WaveSurfer.js + PDF.js




Слой	Выбор	Почему
Auth	JWT: PyJWT + argon2-cffi (pwdlib)	Access 15 мин + refresh 7 дней
Хранение токенов	Access в памяти, refresh в httpOnly-cookie	Защита от XSS
Ротация refresh	Таблица refresh_tokens (hash, user_id, expires_at, revoked_at)	Отзыв при logout
WebSocket auth	Одноразовый ticket через POST /ws/ticket (TTL 30 с, Redis)	Токен не попадает в URL
Rate limit	Redis на /auth/login	Защита от брутфорса

Зависимости: