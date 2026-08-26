# Base44 Dev Environment

## Stack
- TanStack Start + React 19 + Vite 8, Tailwind CSS v4
- Supabase (external DB/auth), Google Gemini (AI), Paystack (payments)
- Node 24 runtime

## Run
```
docker compose -f docker-compose.base44.yml up -d
```
- Web entry on host port 3000 (`vite dev --host 0.0.0.0 --port 3000`)
- Source bind-mounted at /app; node_modules in a named volume
- Live reload enabled (Vite watch polling)

## Env
- `.env.base44-defaults` holds placeholders so the app boots without credentials
- Real secrets (Supabase, Gemini, Paystack) belong in `/run/base44/app.env` (platform-managed, out of repo)
- `BASE44_PUBLIC_HOST_SUFFIX` is passed into the service for Vite allowedHosts

## Credentials needed (external services)
The app boots with placeholders, but these are required for real functionality:
- `SUPABASE_URL` / `VITE_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `PAYSTACK_SECRET_KEY`

## Notes
- Vite config sets `server.host: true`, `allowedHosts: true`, and watch polling for the bind mount
- Vite 8 notes `vite-tsconfig-paths` is now native; harmless to leave
