# Moving RFG AI Scanner off Lovable

Concise, ordered checklist. Assumes you have the zip extracted locally.

## 1. Supabase — own the database
1. Sign up at https://supabase.com (or use existing org).
2. In the Lovable editor: **Cloud → Advanced settings → Export/Transfer** to move the project to your own Supabase org. This keeps: schema, RLS, auth users **with hashed passwords**, storage bucket definitions.
3. In Supabase Dashboard: copy `Project URL`, `anon` (publishable) key, `service_role` key, and DB connection string.

If transfer isn't available: run the migrations under `database/migrations/` on a fresh Supabase project, then bulk-import CSVs from `database/csv-exports/` (users will need to reset passwords).

## 2. AI — replace Lovable Gateway
1. Get a Gemini key at https://aistudio.google.com/apikey.
2. Edit `src/lib/ai-gateway.server.ts` per `README/HANDBOOK.md §5`.
3. Set `GEMINI_API_KEY` in your host's env.

## 3. Google OAuth
1. Google Cloud Console → new OAuth 2.0 Web client.
2. Authorized redirect URIs: `https://<your-domain>/auth/callback` and your Supabase callback `https://<project>.supabase.co/auth/v1/callback`.
3. Paste client ID + secret into Supabase → Authentication → Providers → Google.

## 4. Third-party keys
Get each from `PRIVATE-CONFIGURATION/README.md §5` and set in host env.

## 5. Host the app
Any Node 20+ / edge-compatible host works. Recommended: Cloudflare Workers, Vercel, or Netlify.

```bash
bun install
bun run build
bun run start   # or your host's deploy command
```

Environment variables required at runtime:
```
VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_ID
SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
GEMINI_API_KEY (or LOVABLE_API_KEY if staying on gateway)
FMP_API_KEY, MARKETAUX_API_KEY, FINNHUB_API_KEY, NEWSDATA_API_KEY, TWELVE_DATA_API_KEY
```

## 6. DNS cutover
Point your domain's A/CNAME to the new host, then update Supabase Auth site URL + redirect URLs.

Done.
