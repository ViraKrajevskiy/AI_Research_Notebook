# Документация AI Research Notebook

## Структура

- [Черновики диаграмм](diagrams/drafts/README.md) — новая версия схем; ещё не заменяет проверенные диаграммы из `current/`.
- `requirements/` — исходный PDF с требованиями проекта.
- `planning/` — выбранный стек, описание структуры и статус этапов реализации.
- `diagrams/current/` — схемы, сверенные с кодом на текущей ветке: архитектура, процессы, модель данных, Q&A и Studio.
- `diagrams/status/` — трассировка требований PDF к схемам и текущей реализации.
- `diagrams/archive/previous-target-design/` — старые схемы целевой архитектуры; они описывали функции, которых пока нет в коде.
- `archive/exports/` — сохранённые экспорты проекта, не являющиеся рабочими исходниками.
- [Ревизия старых схем](diagrams/archive/README.md) — что именно в них не соответствует коду.
- `diagrams/archive/drawio-backups/` — резервные копии Draw.io, разложенные по папкам `current/` и `drafts/`.
- `diagrams/reference/concepts/` — общая учебная схема по ИИ, не архитектура приложения.

## Главные документы

- [Как устроен проект: технологии и потоки данных](PROJECT_OVERVIEW.md) — объяснение стека, компонентов, RAG, голосового режима и запуска.
- [Требования](requirements/ai_research_notebook_requirements.pdf)
- [Статус реализации](planning/phases.md)
- [Выбранные технологии](planning/Functions.md)
- [Структура проекта](planning/Project%20Structure.md)

## Актуальные схемы

- [C4-архитектура](diagrams/current/C4.drawio) — четыре страницы: Context, Containers, Components, Code.
- [Фактические процессы](diagrams/current/sequence.drawio)
- [Фактическая модель базы](diagrams/current/Database.drawio)
- [Поток Q&A](diagrams/current/QA.drawio)
- [Поток Studio](diagrams/current/Studio.drawio)
- [Трассировка PDF требований](diagrams/status/RequirementsTraceability.drawio)

Диаграммы показывают наблюдаемую реализацию, а не планируемое поведение. Запуск и интеграционная проверка приложения здесь не выполнялись.


