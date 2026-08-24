# EazyXPro Chart Scanner — Base44 dev notes

## Stack
- TanStack Start (fullstack SSR) + React 19 + Vite 8. Dev server: `npx vite dev`.
- No local database. All data/auth/AI/payments are external services:
  Supabase (DB + auth), Google Gemini (AI scanner), Paystack (payments),
  Firebase Web Push (optional notifications). Telegram was removed (signals are in-app).
- Node 22 (matches render.yaml). npm is the package manager (package-lock.json committed).

## Running here
- `docker compose -f docker-compose.base44.yml up -d` — single `web` service, node:22-slim,
  bind-mounts the repo at /app, runs `npm install && npx vite dev --host 0.0.0.0 --port 3000`.
- `node_modules` is created on the bind mount (persists on the sandbox fs across restarts).
- Env: `.env.base44-defaults` (placeholders, first) + `/run/base44/app.env` (real secrets, last/wins).
- Vite `server.host`/`allowedHosts` are enabled in `vite.config.ts` so the preview's external
  hostname is accepted.

## Booting without credentials
- The app BOOTS and renders the landing page with placeholder Supabase values.
  `src/integrations/supabase/client.ts` lazily creates the client via a Proxy and only throws
  on first access; `AuthGate`/`useAuthStatus` catch that throw and fall back to the anon
  landing page. So a missing-key boot shows the marketing page, not a crash.
- Core features need real credentials: Supabase (URL + publishable/anon key + service role key
  + project ref) for auth/DB, and `GEMINI_API_KEY` for the scanner. Paystack for checkout.

## Env var quirk
- Many vars exist in paired `FOO` + `VITE_FOO` forms (e.g. `SUPABASE_URL` /
  `VITE_SUPABASE_URL`). Vite exposes `VITE_`-prefixed process env vars to `import.meta.env`;
  the client code also falls back to the non-prefixed `process.env` value for SSR. When
  supplying secrets, set BOTH the `VITE_` and non-`VITE_` forms to the same value.

## Verification
- `curl -sf -H "Host: 3000-preview.example.com" http://localhost:3000/` → 200 with the
  EazyXPro title (SSR shell hydrates to the landing page in the browser).
- `docker compose -f docker-compose.base44.yml logs web` shows `VITE ... ready`.
