# RFG AI Scanner — Complete Project Backup

This package contains **every exportable asset** of the RFG AI Scanner project.
Nothing here is a rebuild — this is a **1:1 handover** of what lives on Lovable
today so you can host it anywhere.

## Folder map

```
/source-code/            Full source (tar.gz + browsable tree)
/database/
  /migrations/           All SQL migrations, in order
  /csv-exports/          Row exports of every public table + auth email list
/assets/
  /logos/                FRG logo (frg-logo.png)
  /images/               (empty — app uses tokenized SVG icons, no bitmap images)
  /pdfs/                 Strategy PDFs (0 files — bucket is empty, see reports/missing-items)
  /documents/            Strategy knowledge base as markdown (extracted_text)
/admin/                  Admin dashboard routes + admin API handlers
/ai/
  /prompts/              System prompt, strategy library, gateway helper
  /edge-functions/       Supabase edge functions (none in this project)
  /server-routes-api/    TanStack server routes = your "edge functions"
/config/                 package.json, vite/ts config, env.example (no secrets)
/reports/                Inventory, dependencies, auth, API/services, missing items
/deployment/             (see /migration for hosting-off-Lovable steps)
/migration/              Step-by-step: move DB, secrets, OAuth, deploy
/README/                 This handbook
/UPLOAD-TO-GITHUB/       Ready-to-push subset (safe files only)
/PRIVATE-CONFIGURATION/  Docs for every secret you must supply yourself
```

## What is NOT in this zip and where to get it

| Item | Where it lives | How to retrieve |
|---|---|---|
| `auth.users` rows with hashed passwords | Managed Supabase (Lovable Cloud) | Lovable editor → **Cloud → Advanced settings → Export data** |
| `strategy-docs` storage files (PDFs) | Supabase Storage bucket `strategy-docs` | Bucket is currently **empty** (0 objects). Nothing to export. |
| `LOVABLE_API_KEY` | Lovable-managed | Not exportable. Replace with your own Gemini key — see `/PRIVATE-CONFIGURATION/` |
| Service role key / DB password | Lovable-managed | Available only after you migrate the Supabase project to your own account |
| Google OAuth client secret | Lovable OAuth broker | Create your own in Google Cloud Console |
| Third-party API keys (FMP, Marketaux, Finnhub, Newsdata, Twelve Data) | Provider dashboards | Log in to each provider; see `/PRIVATE-CONFIGURATION/API-KEYS.md` |

## Quick verify

- Source: `source-code/rfg-ai-scanner-source.tar.gz` (+ browsable `tree/`)
- Migrations: `database/migrations/*.sql`
- Data: `database/csv-exports/*.csv` (profiles, user_roles, analyses, strategies, strategy_documents, reviews, storage-objects, auth-users-emails-only)
- Logo: `assets/logos/frg-logo.png`
- AI system prompt: `ai/prompts/analyzer-prompt.server.ts`
- Admin dashboard: `admin/routes/rfg-control-8k2m4x.tsx`

See `HANDBOOK.md` next to this file for the deep-dive developer guide.
