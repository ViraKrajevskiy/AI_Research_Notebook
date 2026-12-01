# Ревизия архивных диаграмм

Эти файлы сохранены как прежний целевой дизайн. Они не описывают текущую реализацию. Для сопровождения кода используйте схемы из `../current/` и сверяйтесь с `../../planning/phases.md`.

## Предыдущий целевой дизайн

- `previous-target-design/C4.drawio` — пять страниц старой архитектуры. Страница `3c_Components_AI_Service` показывает отдельный AI Service, которого в текущем приложении нет: AI-вызовы выполняются из общего backend-кода и Celery worker. Актуальный C4 состоит из четырёх страниц: Context, Containers, Components и Code.
- `previous-target-design/sequence.drawio` — описывает желаемые потоки. В коде сейчас нет ingestion SSE-прогресса, source_ids-фильтра, RRF, query rewrite, проверки groundedness/conflict, graph checkpointing и живой перебивки голоса. Голос принимает запись целиком до stop; Studio не использует заметки и не рендерит отдельные реплики двумя голосами.
- `previous-target-design/DatabaseDiagramV3.drawio` — целевая модель. В текущих SQLAlchemy-моделях нет `IngestJobs`, `ArtifactSources`, `ArtifactNotes`, полей `progress`/`index_version` у источника и таблиц LangGraph checkpoints.
- `previous-target-design/DatabaseDiagram.drawio` — более ранний эскиз со старой структурой и типами. Не использовать как модель текущей базы.
- `previous-target-design/LangGraph/LangGraph_QA.drawio` — целевой граф с rewrite, sufficient/verify/conflict и checkpointing. В текущем графе LangGraph только `retrieve → generate`; streaming endpoint использует отдельный путь без графа.
- `previous-target-design/LangGraph/LangGraph_Podcast.drawio` — целевой сценарий LangGraph с проверкой и подтверждением сценария, двумя голосами и прерыванием/возобновлением. Текущая Studio-генерация выполняется обычной фоновой Celery-задачей и использует один TTS-вызов.

## Справочные и резервные файлы

- `../reference/concepts/ИИ С НУЛЯ ОБЯСНЕНИЕ.drawio` — общая учебная схема по ИИ, а не архитектура этого приложения.
- `drawio-backups/` — резервные копии прежних чертежей, включая подпапки `current/` и `drafts/`. Это не актуальные схемы и не входные файлы для редактирования.

## Источник актуального состояния

- `../current/C4.drawio`
- `../current/sequence.drawio`
- `../current/Database.drawio`
- `../current/QA.drawio`
- `../current/Studio.drawio`
- `../../planning/phases.md`

