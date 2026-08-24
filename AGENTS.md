# Base44 dev environment

## Stack
- TanStack Start + React 19, Vite 8 (SSR dev server). Single service.
- Database/auth/storage: **hosted Supabase** (external — no local DB in compose).
- AI: Google Gemini. Payments: Paystack. Optional: Firebase Web Push, Google OAuth.

## Run
```
docker compose -f docker-compose.base44.yml up -d
```
App is served on host port 3000 by `vite dev`. First start runs `npm install` then `vite dev`.

## Env / secrets
- `.env.base44-defaults` (committed) holds placeholder values so the app boots without credentials.
- `/run/base44/app.env` (platform-managed, outside repo) holds real secrets and is listed LAST in compose `env_file:` so it always wins.
- The landing page (`AuthGate`) gracefully falls back to an anonymous marketing view when Supabase is misconfigured/unreachable, so the preview renders even with placeholders.
- Supabase values are duplicated as `VITE_*` mirrors (e.g. `VITE_SUPABASE_URL`) because the browser client reads `import.meta.env.VITE_*`.

## Vite dev server
`vite.config.ts` sets `server.host: true`, `allowedHosts: true`, `port: 3000` so the preview's external hostname is accepted.

## Verify
- `curl -sf -H "Host: external-preview.example.com" http://localhost:3000/` → 200 with `<title>EazyXPro …</title>`.
- `/src/routes/index.tsx` returns 200 (confirms dev server serves live unhashed source, not a prebuilt bundle).
