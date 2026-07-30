# Audit results (what is actually broken)

I inspected the repo and the live database. Findings:

1. **AI keys "disappear" — root cause found.** Saved keys are encrypted with a secret derived from `AI_KEYS_ENCRYPTION_SECRET`, falling back to `SUPABASE_SERVICE_ROLE_KEY`, then `CRON_SECRET`. `AI_KEYS_ENCRYPTION_SECRET` is **not set**, so the fallback is used. Any difference between Lovable and Render (or a rotated key) makes decryption fail — and the code silently returns an empty string, so the key looks deleted. Also, decryption failure is invisible: no error is shown.
2. **Settings table is empty.** `app_settings` currently has **0 rows** — no routing or provider config has ever persisted in this database. Combined with #1, that explains routing resetting to Gemini after every refresh.
3. **`announcements` table does not exist** in this database. The admin page queries a missing table, so it can never work here. (Your Render DB has one with a legacy NOT NULL `description` column.)
4. **Strategy Library shows zero** — only 1 row exists in `strategies` and `strategy_documents` is admin-only with a deny-all policy; the loader is reading through a blocked path.
5. **No signals tables exist at all** — the current `/api/signals` route has nothing durable behind it. Telegram is still the signal path.
6. **No membership/subscription tables** for Scanner vs Signals packages.

# Render environment variables

Remove (Telegram no longer used, after Phase 3 lands):
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHANNEL_CHAT_ID`

Add (critical — this is what stops keys from vanishing):
- `AI_KEYS_ENCRYPTION_SECRET` — one long random string, set once and never changed.

Keep: `NODE_VERSION`, `DEPLOY_TARGET=node`, `APP_URL`, `VITE_PUBLIC_APP_URL`, all `SUPABASE_*` / `VITE_SUPABASE_*`, `GEMINI_API_KEY` (or `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION`), `PAYSTACK_*`.

# Plan

## Phase 1 — Persistence and broken admin pages
- Make the encryption secret explicit and stable; if decryption fails, surface a clear "key needs re-entry" state in Admin instead of silently blanking it.
- Ensure `app_settings` has a seeded `default` row, and make every save write-then-read-back so the UI shows exactly what is stored.
- Restore Primary → Fallback → Emergency routing with automatic retries (the UI was reduced to a single slot; it comes back with all three, persisted).
- Fix Integration Verification and Strategy Library loading (read strategies and documents through admin server routes, not blocked client paths).
- Create the missing `announcements` table with correct defaults and repair the admin page.

## Phase 2 — Providers
- Auto-detect provider models after a key is entered: connection, latency, status, model dropdown populated automatically.
- OpenRouter: production model list only (GPT-5.5, GPT-5.2 Pro, Claude Sonnet/Opus, Gemini 3.1 Pro, DeepSeek V4 Pro).
- AWS Bedrock as default provider, with `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION` and model detection.

## Phase 3 — Signals module
- New tables: `signals`, `signal_updates`, `signal_audiences`, plus membership/package fields.
- Admin → Signals page with its **own** scanner (the normal scanner stays untouched): upload chart → AI generates a professional signal (Pair, Order Type incl. stops/limits, Entry, SL, TP1–TP3, risk reminder, status).
- Actions: Copy (perfectly formatted), Publish, Save Draft, Delete.
- Audience checkboxes: Free Trial / Signals / Pro / Elite.
- Updates: Break Even, Lock Profit, Re-entry, TP Hit, SL Hit, Closed, Cancelled — with Break Even and Re-entry analysing the newest uploaded chart and returning "not possible yet" when appropriate.
- Delivery rules: Free Trial 3/week (Mon/Wed/Fri, admin-toggled); paid 3–5/day on publish.
- Signals package priced at R200; Auto Trading placed under "Coming Soon".

## Phase 4 — Data reset and users
- SQL to zero all test analytics (revenue, packages, subscribers, payments, elite members).
- SQL to keep only `eazyxpro@gmail.com` and `karabojosephmaledu@gmail.com` as permanent Super Admins (protected by a trigger so they can't be removed) and safely remove all other accounts.

## Phase 5 — Polish
- Broker branding (XM background, Paystack logo), premium animations: glass, particles, moving gradients, animated watermark logo and title.
- Run build, lint, and typecheck; verify each checklist item.

## Technical notes
- Every migration is applied through the database tool and also written to `supabase/migrations/` so you can run the same SQL on any host.
- Nothing already working is rebuilt: the normal scanner, payments, auth, and existing routes are left in place.

Phases 1 and 2 land first since everything else depends on settings actually persisting. Approve and I'll start with Phase 1.
