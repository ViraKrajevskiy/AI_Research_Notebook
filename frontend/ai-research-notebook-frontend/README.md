# AI Research Notebook: frontend

Next.js 14 (App Router) + TypeScript + Tailwind. Данные пока заглушки в `lib/mock.ts`.

```powershell
npm install
npm run dev
```

Открыть http://localhost:3000

Структура: `app/` (страница, layout), `components/` (AuthScreen, Sidebar, Chat, Viewer, Settings), `lib/` (типы, заглушки, тема).
Подключение API: заменить `reply()` и `SOURCES` в `lib/mock.ts` запросами (TanStack Query, SSE).
