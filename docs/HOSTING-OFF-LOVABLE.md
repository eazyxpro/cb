# Production Hosting Checklist

Current checklist for running EazyXPro AI Scanner independently on Render, Supabase, Gemini, and the custom domain.

## 1. Supabase — own the database
1. Sign up at https://supabase.com (or use existing org).
2. In Supabase Dashboard, copy `Project URL`, publishable key, service role key, and DB connection string.
3. Put the public keys in both `VITE_*` and server variable forms where `.env.example` lists them.

For a fresh Supabase project, run the migrations under `supabase/migrations/` in order, then seed/import any required production data.

## 2. AI — Gemini
1. Get a Gemini key at https://aistudio.google.com/apikey.
2. Set `GEMINI_API_KEY` in Render for the web service.
3. Optional: set `GEMINI_MODEL`; default is `gemini-2.0-flash`.

## 3. Google OAuth
1. Google Cloud Console → new OAuth 2.0 Web client.
2. Authorized redirect URIs: `https://<your-domain>/auth/callback` and your Supabase callback `https://<project>.supabase.co/auth/v1/callback`.
3. Paste client ID + secret into Supabase → Authentication → Providers → Google.

## 4. Third-party keys
Get each from `PRIVATE-CONFIGURATION/README.md §5` and set in host env.

## 5. Host the app
Render is the production host for this project. The included `render.yaml` pins Node.js 22, which is required by the current backend client.

```bash
bun install
bun run build
bun run start   # or your host's deploy command
```

Environment variables required at runtime (set `PAYSTACK_CURRENCY=USD` so displayed and charged plan prices remain in dollars):
```
VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_ID
SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
GEMINI_API_KEY, GEMINI_MODEL
FMP_API_KEY, MARKETAUX_API_KEY, FINNHUB_API_KEY, NEWSDATA_API_KEY, TWELVE_DATA_API_KEY
```

## 6. DNS cutover
Domain is `https://rfgchartscanner.online`. Keep Supabase Auth Site URL and redirect URLs pointed at this domain.

Done.
