# PRIVATE CONFIGURATION — secrets you supply yourself

This folder deliberately contains **no secret values**. Every entry below tells
you what's missing, why, where to get it, and which file will consume it.

## Missing values

### 1. `LOVABLE_API_KEY`
- **Why missing**: Lovable-managed, not exportable in plaintext.
- **Replacement**: Get your own **Google Gemini API key** at https://aistudio.google.com/apikey
- **Consumed by**: `src/lib/ai-gateway.server.ts` — see `README/HANDBOOK.md §5` for the 4-line swap.
- **Env var**: `GEMINI_API_KEY`

### 2. `SUPABASE_SERVICE_ROLE_KEY`
- **Why missing**: Lovable Cloud never exposes it to the editor.
- **How to get**: Only available **after** you transfer the Supabase project to your own Supabase account (Lovable Cloud → Advanced settings → Export/Transfer). Then Supabase Dashboard → Project Settings → API → `service_role` key.
- **Consumed by**: `src/integrations/supabase/client.server.ts` (server-only)
- **Env var**: `SUPABASE_SERVICE_ROLE_KEY`

### 3. `SUPABASE_DB_URL` / database password
- **Why missing**: Same reason — only visible after project ownership transfer.
- **How to get**: Supabase Dashboard → Project Settings → Database → Connection string.
- **Env var**: `SUPABASE_DB_URL`

### 4. Google OAuth client ID + secret
- **Why missing**: Currently uses Lovable's shared OAuth broker.
- **How to get**: Google Cloud Console → APIs & Services → Credentials → Create OAuth 2.0 Client ID (Web application). Add your production redirect URIs.
- **Consumed by**: Supabase Dashboard → Authentication → Providers → Google
- **Env vars**: none in code — pasted into Supabase Auth settings.

### 5. Market/news data provider keys
| Key | Provider | Where to get |
|---|---|---|
| `FMP_API_KEY` | Financial Modeling Prep | https://financialmodelingprep.com/developer |
| `MARKETAUX_API_KEY` | Marketaux | https://www.marketaux.com/account/dashboard |
| `FINNHUB_API_KEY` | Finnhub | https://finnhub.io/dashboard |
| `NEWSDATA_API_KEY` | NewsData.io | https://newsdata.io/dashboard |
| `TWELVE_DATA_API_KEY` | Twelve Data | https://twelvedata.com/account |

Consumed by: server routes / server functions that call these providers (search the source for the env var name to find call sites).

## After you have every value

Copy `config/env.example` to `.env` at project root and fill in the values.
Never commit the filled `.env` — `.gitignore` already excludes it.
