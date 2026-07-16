# RFG AI Scanner — Developer Handbook

Assume you (or another AI) have never seen this project. This document is the
map.

## 1. What it is

A premium trading-chart AI scanner. Users upload chart screenshots; the app
sends them to a multimodal LLM together with the administrator's uploaded
trading strategy knowledge base, and returns a structured verdict (BUY_NOW /
SELL_NOW / WAIT / etc.) with confidence, confluences, entry/SL/TP.

## 2. Stack

- **Framework**: TanStack Start 1.x (React 19 + Vite 7 + SSR on Cloudflare-style Workers)
- **Styling**: Tailwind v4 (`src/styles.css` with `@theme` tokens — no `tailwind.config.js`)
- **Backend**: Supabase (Lovable Cloud) — Postgres, Auth, Storage, RLS
- **AI**: Lovable AI Gateway (OpenAI-compatible) → currently `google/gemini-3-flash-preview`
- **Auth**: Supabase email/password + Google OAuth via Lovable broker
- **Deploy**: Lovable hosting today; portable to any Node/edge host

## 3. Routing

File-based under `src/routes/`. Never edit `routeTree.gen.ts`.

- `/` — landing (`src/routes/index.tsx`)
- `/auth`, `/forgot-password`, `/reset-password` — public auth
- `/_authenticated/*` — protected subtree (client-side gate, `ssr:false`)
  - `history.tsx` — user analysis history
  - `rfg-control-8k2m4x.tsx` — **admin dashboard** (obfuscated slug, admin-only)
- `/api/*` — TanStack server routes = HTTP endpoints
  - `analyze.ts` — the scan endpoint
  - `documents.ts` — admin: upload / re-extract / delete strategy PDFs
  - `strategies.ts` — admin: CRUD strategies
  - `admin-users.ts` — admin: grant/revoke roles
  - `history.ts`, `reviews.ts`, `strategy-library.ts`

## 4. Database

Public tables (all with RLS):

| Table | Purpose | Key policies |
|---|---|---|
| `profiles` | Mirror of `auth.users` with app-level fields | Owner read/update |
| `user_roles` | `user`, `admin`, `super_admin` (separate table — never on profile) | Owner read; `has_role()` SECURITY DEFINER function |
| `strategies` | Admin-defined trading strategies | Enabled ones readable by all authenticated |
| `strategy_documents` | PDFs / notes / images per strategy; stores `extracted_text` used as AI knowledge base | No direct client access (admin API only) |
| `analyses` | Every scan result | Owner read/insert/delete; admins see all |
| `reviews` | Homepage reviews | Public read |

Admin emails (auto-granted super_admin via `handle_new_user()` trigger):
- richforeverglobal@gmail.com
- 90371maledu@gmail.com
- karabojosephmaledu@gmail.com
- k4yddu@gmail.com

Storage bucket: `strategy-docs` (private).

## 5. The AI system — end to end

### Prompt
- `src/lib/analyzer-prompt.server.ts` — the massive `SYSTEM_PROMPT` (rules, workflow steps A–G, confluence engine, confidence formula, verdict enum, JSON schema).

### Knowledge base assembly
- `buildStrategyCorpus()` iterates every enabled strategy in `public.strategies`, joins their `strategy_documents.extracted_text`, and concatenates the whole thing into the user turn.
- Text is capped at 20,000 chars per doc.

### Gateway
- `src/lib/ai-gateway.server.ts` — creates OpenAI-compatible client with `Lovable-API-Key` header pointed at `https://ai.gateway.lovable.dev/v1`.
- Model: `google/gemini-3-flash-preview` (constant `CHAT_MODEL`).

### Scan flow (`/api/analyze`)
1. Client `POST`s images + optional context.
2. Server authenticates user via `requireSupabaseAuth`.
3. Server pulls all enabled strategies + their docs, builds corpus.
4. Server calls `generateText` with system prompt + corpus + user's images (as `image` content parts).
5. Response JSON is parsed and persisted into `public.analyses`.

### PDF/image ingestion (admin uploads)
- `/api/documents` POST — admin uploads PDF/image/note; server uploads to `strategy-docs` bucket, then calls Gemini via the same gateway to **extract full text** from the file (data URL, `image` or `file` content part). Extracted text is stored in `strategy_documents.extracted_text` — that's what future scans consume.
- PATCH re-runs extraction on an existing stored file.

### Confidence & grade
Computed **by the model** per rules in the system prompt (base 30 + 5 per confluence + HTF/strategy bonuses − mismatch penalties → mapped to bands and A+/A/B/C/D grade).

### Replacing Lovable AI Gateway with your own Gemini API key
Edit `src/lib/ai-gateway.server.ts`:

```ts
// BEFORE:
baseURL: "https://ai.gateway.lovable.dev/v1",
headers: { "Lovable-API-Key": process.env.LOVABLE_API_KEY! }

// AFTER (direct Google Gemini via OpenAI-compat endpoint):
baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
headers: { Authorization: `Bearer ${process.env.GEMINI_API_KEY!}` }
```

Set `GEMINI_API_KEY` in your env. Keep the model id as `gemini-2.5-flash` or your chosen Gemini variant (rename `CHAT_MODEL`). Everything else — the prompt, the flow, the parsing — is unchanged.

## 6. Server-side patterns to preserve

- `createServerFn` + `.middleware([requireSupabaseAuth])` for user-scoped RPC.
- File routes under `src/routes/api/` for HTTP endpoints (webhooks, admin, analyze).
- Never import `client.server.ts` (service-role) at module scope of a route file — always `await import(...)` inside the handler.
- `src/start.ts` registers `attachSupabaseAuth` so the browser client sends bearer tokens to server functions.

## 7. Frontend patterns

- Design tokens in `src/styles.css` under `@theme` — never hardcode colors in components.
- shadcn components in `src/components/ui/` (do not restyle; extend via variants).
- Admin dashboard route slug is intentionally obfuscated (`rfg-control-8k2m4x`).

## 8. Where to continue

- To add a strategy: use the admin dashboard → Strategies tab.
- To upload a strategy PDF: admin dashboard → open strategy → Documents panel.
- To change model: `src/lib/ai-gateway.server.ts` → `CHAT_MODEL`.
- To change the prompt: `src/lib/analyzer-prompt.server.ts`.
