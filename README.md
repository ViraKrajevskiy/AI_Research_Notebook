# AI Research Notebook

AI-powered notebooks for document and audio ingestion, source-grounded Q&A, citations, notes and study artifacts. The application now has a persistent FastAPI/PostgreSQL backend and a Next.js client connected to the main workflows.

## Start the development stack

1. Install Docker Desktop and start it. Compose starts in automatic provider mode; if no inference keys are configured, select the test provider in the UI.
2. Run `powershell -ExecutionPolicy Bypass -File .\Start-Notebook.ps1` from the repository root. Alternatively run `docker compose up --build -d`.
3. Open `http://localhost:8080`. API docs: `http://localhost:8080/docs`; health check: `http://localhost:8080/health`. Stop the containers with `powershell -ExecutionPolicy Bypass -File .\Stop-Notebook.ps1` (data is preserved).

Compose starts PostgreSQL with pgvector, Redis, the FastAPI API, a Celery worker, the Next.js web app, Nginx and Silo (the maintained MinIO-compatible S3 object store). Source and generated audio objects go to S3; local runs without `S3_ENDPOINT_URL` use `backend/uploads` instead. Alembic migrations run before the API starts.

## Automated local stack check

After starting the stack, run `powershell -ExecutionPolicy Bypass -File .\scripts\Check-Stack.ps1` from the repository root. It checks Docker container state, backend/database health, worker-to-Redis connectivity, the frontend and provider-status endpoints, and the live voice WebSocket route. It uses Docker CLI and HTTP checks without parsing Compose configuration or printing provider keys. The AI check uses a synthetic invalid one-use ticket and does not send a paid model request. If the app uses a port other than 8080, pass it with `-Port`, for example `-Port 8090`.

The model selector switches chat, streamed Q&A, voice answers and generated study text between Gemini, Groq, OpenAI, Zehn and a local test provider. The browser receives provider names and configured/not-configured status only; API keys stay in backend environment variables. Add any available keys to your local `.env` using the variable names `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY` and `ZEHN_API_KEY`. Optional model overrides are `GEMINI_MODEL`, `GROQ_MODEL`, `OPENAI_MODEL` and `ZEHN_LLM_MODEL`. Never paste secret values into chat or commit `.env`.

With no Zehn key, document ingestion uses deterministic local hash embeddings and lexical ranking; with a Zehn key and `AI_MODE=auto`, it uses Zehn embeddings/reranking. Audio transcription and speech output use Zehn and need its key. Choosing the local test provider returns deterministic demo text and does not make an external model request.

## Email codes for registration and password reset

Registration and password recovery use six-digit, one-use email codes. With `EMAIL_PROVIDER=mock`, the code is written to backend logs for local development; after requesting a code, run `docker compose logs -f backend` and use the latest `DEV ONLY` code. Mock mode does not send email.

For actual mail, create a Resend account, verify a sender/domain, and create an API key in its dashboard. Put these settings in the local `.env` file (never commit it or paste its secret into chat):

```dotenv
EMAIL_PROVIDER=resend
EMAIL_API_KEY=re_your_private_key
EMAIL_FROM=AI Research Notebook <noreply@your-verified-domain.example>
```

The app sends verification codes through the Resend email API. A sender address must belong to a verified domain. To switch back to local simulation, set `EMAIL_PROVIDER=mock` and leave the key empty. The application cannot create a provider key on your behalf; Resend issues it from your account.

## Main API routes

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/auth/password/reset/code`, `POST /api/auth/password/reset` and authenticated `POST /api/auth/password/change/code`
- `GET/POST /api/notebooks`, `DELETE /api/notebooks/{id}`
- `POST /api/notebooks/{id}/sources`, `GET /api/notebooks/{id}/sources`, `GET /api/sources/{id}`, `PATCH/DELETE /api/sources/{id}`, `POST /api/sources/{id}/retry`
- `GET /api/notebooks/{id}/messages`, `POST /api/notebooks/{id}/ask`, `POST /api/notebooks/{id}/ask/stream`
- `GET/POST /api/notebooks/{id}/notes` and `PATCH/DELETE /api/notebooks/{id}/notes/{note_id}`
- `GET/POST /api/notebooks/{id}/artifacts`; generated audio is served from the matching artifact audio route.
- `POST /api/ws/ticket` issues a single-use ticket for the `/ws/voice` WebSocket.

Every notebook and source operation checks the authenticated user. Q&A searches only active, ready sources owned by that user, combines pgvector and PostgreSQL full-text candidates, reranks them, and returns citations with page or audio timestamps.

## Implemented in this iteration

- Argon2 password hashes; JWT access tokens held in browser memory; rotating, hashed refresh tokens in an HttpOnly cookie; logout revocation; Redis login rate limiting; one-use WebSocket tickets.
- Persistent users, notebooks, sources, chunks, messages, citations, notes and artifacts, with Alembic migrations.
- Celery ingestion and artifact queues with retries, Redis broker, S3 object storage, pgvector HNSW and full-text GIN indexes.
- Frontend registration/login, notebook creation, file upload/status, active source selection, citations, streamed answers, persistent notes, generated artifacts and a WebSocket voice turn.
- Email-code password recovery from the login screen and code-confirmed password change in Settings.

## How the app works

The app is a **modular monolith**: one FastAPI backend handles the API, while a separate Celery worker runs long jobs using the same backend code. Docker Compose starts these processes and their infrastructure together.

1. **Upload:** the browser sends a document or media file to FastAPI. The file goes to object storage, then a Celery task extracts its text. Audio/video is converted by FFmpeg and transcribed through the configured speech provider.
2. **Index:** the worker splits extracted text into passages and stores them in PostgreSQL. pgvector keeps vector representations; PostgreSQL full-text search keeps a lexical index.
3. **Ask:** the backend searches only selected, processed sources, ranks matching passages and sends the context to the chosen AI provider. The answer streams to the browser over SSE with citations.
4. **Voice:** the browser uses Silero VAD to detect speech, then sends the recorded turn to the backend over WebSocket. The backend handles transcription and spoken reply through the configured Zehn integration.
5. **Save and create:** notes are stored by the API. Study guides, glossaries, quizzes and other Studio artifacts are generated by Celery and saved with their usage information.

PostgreSQL stores application records, Redis carries background-job messages and short-lived codes/tickets, and the S3-compatible service stores uploaded and generated files. Nginx provides the browser's single entry point to the frontend and API.

## Remaining work from the brief

The non-streamed Q&A endpoint uses a two-node LangGraph retrieval/generation flow; the SSE endpoint runs search and generation directly. PostgreSQL checkpointing is not configured. Voice is a record-stop-transcribe-answer-synthesize turn, not continuous duplex. TanStack Query, local vLLM/Qwen and BGE models, local faster-whisper/Piper, Langfuse/Ragas evaluations and a broad automated quality suite are not wired in. Silero VAD is used in the browser. Audio overview currently uses one synthesized voice, not distinct hosts. Mock answers are for UI/API development only. The Compose stack is a development baseline, not a hardened production deployment.

## Local development

For the API, start PostgreSQL with pgvector and Redis, configure the variables described in `.env.example`, install `backend/requirements.txt`, apply migrations with `alembic upgrade head` from `backend`, then run `uvicorn app.main:app --reload`. Run the Celery worker from the same directory with `celery -A app.worker.celery_app worker --loglevel=INFO`.

For the UI, run `npm ci` and `npm run dev` in `frontend`. Configure a local reverse proxy or Next.js rewrite so `/api` and `/ws` reach the backend.

## Project documentation

- [Обзор проекта и технологий](about_project/PROJECT_OVERVIEW.md) — как связаны фронтенд, API, база, очередь, AI, поиск и голосовые функции.
See [about_project/README.md](about_project/README.md) for the requirements PDF, implementation phases, and current-state diagrams. Current diagrams describe implemented behavior; older target-design diagrams and Draw.io backups are kept in the archive.
See [LOCAL-COMMANDS.md](LOCAL-COMMANDS.md) for a short list of common start and log commands.





