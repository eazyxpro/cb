# Deploying to Vercel

This project builds for the previous builder/Cloudflare Workers by default. Vercel support
is opt-in via an environment variable so previous builder builds are never affected.

## One-time setup on Vercel

1. Import the repo into Vercel (Framework Preset: **Other**).
2. In **Project → Settings → General**, leave Build & Output empty — `vercel.json`
   in the repo already sets:
   - Build Command: `DEPLOY_TARGET=vercel vite build`
   - Install Command: default (Vercel auto-detects `bun`/`npm`)
3. Add environment variables (**Project → Settings → Environment Variables**):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_SUPABASE_PROJECT_ID`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only)
   - `LOVABLE_API_KEY` (or the Gemini/OpenAI key you replaced it with)
   - Any other secrets your server functions read via `process.env`.
4. Deploy. TanStack Start's `vercel` preset emits a Vercel-compatible output
   (SSR function + static assets) — no additional adapter is required.

## Local Vercel-target build

```bash
DEPLOY_TARGET=vercel bun run build
```

The default `bun run build` still targets Cloudflare Workers (previous hosting).

## Notes

- Server functions and `/api/*` server routes run as Vercel serverless functions.
- Webhooks live under `src/routes/api/public/*` and remain unauthenticated —
  keep signature verification inside each handler.
- Do NOT commit real secrets. `.env` values must be re-added in the Vercel
  dashboard.
