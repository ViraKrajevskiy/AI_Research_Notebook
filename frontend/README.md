# AI Research Notebook: frontend

Next.js 14 (App Router), TypeScript and Tailwind. Authentication, notebooks, source uploads, Q&A/SSE, notes, artifacts, account preferences and the WebSocket voice turn use the FastAPI backend. Panel layout and a few presentation-only settings remain local to the browser.

```powershell
npm ci
npm run dev
```

Open http://localhost:3000. In local development, route `/api` and `/ws` to the backend. The Docker Compose stack configures Nginx for these paths.

The API client is in `lib/api.ts`; access tokens stay in module memory and the backend refresh cookie restores sessions after reload. See the root README for API routes, running the backend and the remaining project phases.
