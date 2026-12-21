# Coyn Booster

Coyn Booster is the rebranded continuation of the existing TanStack Start/React project. The home page is a **non-operational EA dashboard preview**. It does not connect to MT5, send orders, or run a background trading engine. Keep the existing strategy documents and scanner code; do not treat the dashboard preview as production trading software.

## Replit AI handoff: read first

This repository is an existing application, not a finished trading bot. Continue from
the current branch rather than rebuilding from scratch. Review this section and the
existing code before changing infrastructure or removing features. Keep the app
private and do not connect trading accounts or enable real trading during setup.

**Current work:** a black-and-white Coyn Booster dashboard preview, renamed control
portal at `/cb-control-no-acces`, focused admin navigation, and a Google sign-in
entry point using the existing Supabase integration. The current Supabase migration
pauses public trials and adds admin-granted access windows; it has not been applied
to the production database as part of this work. Existing production users were not
modified. No Replit deployment or external provider configuration has been done.

**Security blocker:** the existing authorization and database policies must be
reviewed and hardened before exposing admin access. In particular, legacy owner
role-grant logic relies on profile email, while existing migrations allow users to
update their own profiles. Do not treat the new portal URL, Google sign-in button,
or this draft implementation as sufficient protection. Review existing role grants
and database triggers as well as application checks; restrict privileges using a
trusted provider-verified identity and server-controlled roles, without locking
out the owner. Verify the deployed database's actual policies rather than assuming
that all migrations have been applied. Do not expose secrets or user data in logs.

**Integration decisions for Replit AI:**

1. Establish private hosting, authentication, and persistent database/storage.
   The current app uses Supabase throughout. Replit's services may be used instead,
   but first inventory and migrate accounts, roles, strategies, document records,
   private files, billing, and access grants with backups and verification. Do not
   delete the existing database or files as a shortcut. Ask the owner before
   switching providers or changing production data. Store secrets only in the
   chosen provider's secret manager, never in the frontend or repository.
2. Provide Google-based owner sign-in for `karabojosephmaledu@gmail.com`, using
   verified provider identity and a server-controlled role. Preserve other
   authorized administrators until the owner decides otherwise. Google
   configuration, allowed callbacks, and the necessary existing identity have not
   been verified. Add reversible, escalating account/IP throttling and alerts with
   an owner recovery procedure; do not permanently ban shared or changing IPs or
   shut down the whole site. A three-device limit was requested but needs a
   secure device-enrollment and recovery design. Enable provider-side MFA where
   available; email ownership alone does not guarantee account security.
3. Preserve the strategy material. Source PDFs are under
   `public/public/strategies/`, embedded text is in
   `src/lib/strategy-library.server.ts`, and Supabase may hold additional
   `strategies`, `strategy_documents`, and storage records. The `public` directory
   can be served to visitors: do not assume these PDFs are private. Decide with
   the owner whether to move them to access-controlled storage, preserving originals
   and references. Compare every extraction against its source; identify missing or
   truncated documents and get approval for precise executable rules rather than
   inventing them.
4. Implement an MT5-terminal EA/bridge for the owner's Exness demo account and a
   persistent worker independent of the browser. Confirm broker support and
   deployment requirements before choosing a service. The current
   `src/lib/mt5/` connector, executor, and monitor are placeholders; the executor
   rejects orders. Exness API keys and MT5 account credentials are not configured;
   never request or paste them into chat or frontend code. If credentials are
   required, guide the owner to the appropriate secure service or terminal.
5. Before any order, validate current market data, connection, broker volume and
   margin constraints, position limits, duplicate signals, and configured risk
   limits. Blank profit/loss limits mean disabled, not zero. Stop opening orders
   on unreliable data or connection loss and provide an emergency stop. Design
   safe shutdown and recovery behavior explicitly with the owner.
6. The owner wants optional automatic position protection: for example, once a
   position reaches an agreed profit threshold, try to move its stop to target
   a small positive amount, and optionally close on a defined reversal. Confirm
   whether thresholds apply per position or to all positions, account currency,
   costs, and exact reversal rules before implementation. Stop orders can slip,
   be rejected, or execute at a loss; they cannot guarantee profit. Automatic
   sizing must respect broker constraints and reject unsafe orders rather than
   promise an optimal or profitable setting. Never promise a specific return.
7. Test on a demo account first: authorization and non-admin denial, safe secret
   handling, complete strategy retrieval, connection loss, duplicate prevention,
   limits, restarts, stop modification failures, and emergency shutdown. Keep live
   trading disabled until independently verified and explicitly approved.

**Starting points:** `src/routes/index.tsx` (dashboard preview),
`src/routes/auth.tsx` and `src/routes/api/admin-session.ts` (current sign-in flow),
`src/lib/server-auth.server.ts` (server authorization),
`src/routes/_authenticated/cb-control-no-acces.tsx` (admin UI),
`src/routes/api/documents.ts` and `src/lib/strategy-library.server.ts` (strategies),
`src/lib/mt5/` (non-operational trading contracts), and `supabase/migrations/`
(database history). The admin AI usage view reads application request logs; it does
not show Replit billing or credits.

## Current state

- The UI uses a monochrome Coyn Booster brand and includes a recommended Exness signup link.
- Account access still depends on the existing Supabase integration. Google sign-in requires external setup and the authorization security review above; Replit Auth and Replit-hosted AI are not configured.
- The admin menu is focused on the overview, read-only scanner activity, strategy library, users/access, subscriptions/payments, and recorded AI usage.
- The new migration disables public free trials and adds admin-granted temporary access; apply Supabase migrations to activate this behavior. Existing production accounts were not changed.
- The strategy library and source PDFs are preserved. The current repository audit found 16 PDFs, 17 embedded entries, and 10 embedded texts clipped at 6,000 characters; these need source review before automation.
- MT5 pairing, Exness server discovery, automated execution, risk enforcement, and continuous hosting remain unimplemented. Use an MT5-terminal EA architecture and demo testing before any live trading.

## Preserved project capabilities

- Existing chart-analysis APIs and strategy retrieval remain in the codebase, but this dashboard preview does not expose a working chart-upload scanner.
- Existing Supabase-backed accounts, strategy documents, and billing data integrations are preserved.
- Admin role management, account suspension/reactivation, plan management, and subscription/payment visibility remain.
- AI usage displays recent records, token totals, and estimated costs from the current AI request logs. It does not report Replit account credits.
- Account deletion is disabled in the admin API to preserve records; admins can suspend a user's access while retaining their profile and history.

## Tech stack

- Runtime/app framework: TanStack Start + React 19
- Styling: Tailwind CSS
- Database/auth/storage: Supabase
- AI: Google Gemini via Vercel AI SDK / OpenAI-compatible provider
- Payments: Paystack
- Messaging: Telegram Bot API
- Browser notifications: Firebase Web Push
- Current host: Vercel
- Portable target: any Node-capable host; Firebase Hosting requires Cloud Functions or Cloud Run for server routes

## Required software

- Node.js 24.x recommended
- npm, pnpm, yarn, or bun
- Supabase account/project
- Google AI Studio Gemini API key
- Paystack account
- Telegram bot and group/channel IDs
- Firebase project if using browser notifications

## Folder structure

```txt
src/
  components/              Shared UI and scanner cards
  components/AuthGate.tsx  Access notice and authenticated request headers
  integrations/supabase/   Supabase clients and generated types
  lib/                     AI, Paystack, Telegram, scan limits, auth helpers
  routes/                  TanStack Start routes and API routes
  routes/_authenticated/   Authenticated app/admin pages
  routes/api/              Server endpoints
  routes/legal/            Legal pages
supabase/migrations/       SQL migrations and repair migration
public/                    Static assets and service worker
vercel.json                Vercel build config
.env.example               Environment variable template
MIGRATION.md               Platform migration guide
```

## Installation

```bash
git clone <your-repo-url>
cd eazyxpro
npm install
cp .env.example .env.local
npm run dev
```

## Production build and start

For a Node server host, build using the Node deployment target:

```bash
npm install
npm run build:render
npm run start
```

Render settings:

```txt
Build Command: npm install && npm run build:render
Start Command: npm run start
```

`npm run build:render` creates Nitro's Node server output at `.output/server/index.mjs`; `npm run start` runs that server.

Fill `.env.local` with real values before running features that depend on external services.

## Environment variables

Use `.env.example` as the source of truth. Never commit real secret values.

Minimum required for the scanner:

```txt
SUPABASE_URL
VITE_SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
GEMINI_API_KEY
GEMINI_MODEL=gemini-2.0-flash
```

Required for Paystack:

```txt
PAYSTACK_SECRET_KEY
PAYSTACK_SECRET_KEY_TEST
PAYSTACK_CURRENCY
USD_TO_ZAR_RATE
PAYSTACK_WEBHOOK_SECRET
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
```

Required for Telegram workflows:

```txt
TELEGRAM_BOT_TOKEN
TELEGRAM_ADMIN_GROUP_CHAT_ID
TELEGRAM_CHANNEL_CHAT_ID
```

Required for Firebase Web Push:

```txt
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_VAPID_KEY
```

Required for Google OAuth button:

```txt
VITE_ENABLE_GOOGLE_OAUTH=true
```

Google OAuth credentials themselves are configured inside Supabase Auth Providers.

## Database setup

The app expects Supabase tables, policies, storage, triggers, and repair columns from `supabase/migrations`.

Recommended setup for a new Supabase project:

1. Create a Supabase project.
2. Open Supabase Dashboard → SQL Editor.
3. Run migrations in filename order from `supabase/migrations`.
4. If you are repairing an existing database, run the consolidated repair migration:

```txt
supabase/migrations/20260720111500_repair_production_schema.sql
```

5. Create/verify the `strategy-docs` storage bucket if strategy uploads are used.
6. Add Supabase env vars to your host.

## SQL migration instructions

If moving an existing project, export your current Supabase data first.

For final schema compatibility, run this file in Supabase SQL Editor:

```txt
supabase/migrations/20260720111500_repair_production_schema.sql
```

Where to paste it:

1. Supabase Dashboard → SQL Editor.
2. New query.
3. Paste the full SQL file.
4. Click Run.
5. Confirm no errors.

That repair migration is idempotent and uses `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` where appropriate.

## Supabase setup

1. Create Supabase project.
2. Copy Project URL to `SUPABASE_URL` and `VITE_SUPABASE_URL`.
3. Copy publishable/anon key to `SUPABASE_PUBLISHABLE_KEY` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Copy service role key to `SUPABASE_SERVICE_ROLE_KEY`.
5. Configure Auth redirect URLs for your production domain.
6. Keep public signups disabled for the private dashboard preview.
7. Enable Google provider for administrator sign-in (see Google OAuth setup below).
8. Run SQL migrations.
9. Create storage bucket `strategy-docs` if not created by migrations.

## Gemini AI setup

1. Open Google AI Studio.
2. Create a Gemini API key.
3. Add `GEMINI_API_KEY` to your host secrets.
4. Set `GEMINI_MODEL=gemini-2.0-flash`.
5. Redeploy.
6. Test scanner upload and strategy PDF extraction.

If scanner shows depleted credits, add credits to the Google account or replace `GEMINI_API_KEY` with a funded key.

## Telegram setup

1. Open Telegram and message BotFather.
2. Create a bot and copy the token to `TELEGRAM_BOT_TOKEN`.
3. Add the bot to your private admin group.
4. Send a message in that group.
5. Use Telegram `getUpdates` to find the admin group chat ID.
6. Add it as `TELEGRAM_ADMIN_GROUP_CHAT_ID`.
7. Add the bot as admin to your public/official channel.
8. Post once and use `getUpdates` to find the channel chat ID.
9. Add it as `TELEGRAM_CHANNEL_CHAT_ID`.
10. Test Admin → Telegram Integration, testimonials, and Send to Telegram.

## Paystack setup

1. Create Paystack account.
2. Copy test or live secret key to `PAYSTACK_SECRET_KEY` or `PAYSTACK_SECRET_KEY_TEST`.
3. Set `PAYSTACK_CURRENCY`, usually `ZAR`.
4. Set `USD_TO_ZAR_RATE`.
5. Configure callback URL:

```txt
https://your-domain.com/api/paystack-callback
```

6. Configure webhook URL:

```txt
https://your-domain.com/api/paystack-webhook
```

7. Paystack webhook signatures use your Paystack secret key. Leave `PAYSTACK_WEBHOOK_SECRET` empty unless you intentionally use a separate value.
8. Test Scan Pack, Pro, and Elite.

## Google OAuth setup

Google OAuth is used for the admin sign-in screen, but the existing role/owner
checks need the security review described above before deployment. The app has no
public registration screen; provider-side signups must be disabled separately.

1. Create OAuth credentials in Google Cloud Console.
2. Enable Google in Supabase Authentication → Providers and add its client ID and secret.
3. Add the Supabase callback URL from the provider settings to Google Cloud Console.
4. Add your deployed app origin and `https://your-domain.com/auth` to Supabase Auth's allowed
   redirect URLs.
5. Set `VITE_ENABLE_GOOGLE_OAUTH=true` in the host and redeploy.
6. Disable public signups in Supabase Auth so only pre-existing accounts can authenticate.
7. Test with `karabojosephmaledu@gmail.com`, then verify a non-admin Google account is denied.

## Firebase Web Push setup

1. Create Firebase project.
2. Create Web App.
3. Copy Firebase web config into `VITE_FIREBASE_*` vars.
4. Create Web Push certificate/VAPID key.
5. Add public VAPID key to `VITE_FIREBASE_VAPID_KEY`.
6. Ensure `public/firebase-messaging-sw.js` is deployed at site root.
7. Test browser notification permission and token registration.

## Firebase Hosting deployment notes

Firebase Hosting alone cannot run all server routes. This app uses TanStack Start server routes for scanner, Paystack, Telegram, Supabase admin operations, and API endpoints.

Use one of these options:

- Firebase Hosting + Cloud Functions/Cloud Run for the Node server.
- Cloud Run directly with a Node container.
- Any Node-capable host that supports SSR/server routes.

Generic Firebase approach:

1. Build the app with `npm run build`.
2. Configure Firebase Hosting rewrites to your Cloud Function or Cloud Run service.
3. Store server-only secrets in Firebase Functions config or Google Secret Manager.
4. Store public `VITE_*` values at build time.
5. Deploy hosting and backend together.

## GitHub deployment instructions

Import the branch containing the Coyn Booster changes into Replit, or merge its
pull request before importing the default branch. Do not follow older branch names
in historical migration documents without checking their current status.

## Production checklist

- [ ] Latest branch checked out.
- [ ] Dependencies installed.
- [ ] `.env.local` or host env configured.
- [ ] Supabase migrations run.
- [ ] Supabase Auth redirect URLs set.
- [ ] Gemini key funded and set.
- [ ] Paystack callback/webhook URLs updated.
- [ ] Telegram bot token and chat IDs set.
- [ ] Firebase web config and VAPID key set if using notifications.
- [ ] Build passes with `npm run build`.
- [ ] Scanner test passes.
- [ ] Re-entry test passes.
- [ ] Paystack test checkout passes.
- [ ] Telegram Send to Channel works.
- [ ] Review submission/approval works.
- [ ] Admin dashboard works.
- [ ] Custom domain DNS points to new host.

## Troubleshooting

### Supabase URL/key errors
Check:

```txt
SUPABASE_URL
VITE_SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Redeploy after changing any `VITE_*` variable.

### Gemini Bad Request / Unauthorized / Too Many Requests
Check:

```txt
GEMINI_API_KEY
GEMINI_MODEL=gemini-2.0-flash
```

Make sure the Google account has active credits/quota.

### Paystack checkout fails
Check:

```txt
PAYSTACK_SECRET_KEY or PAYSTACK_SECRET_KEY_TEST
PAYSTACK_CURRENCY
USD_TO_ZAR_RATE
APP_URL or VITE_PUBLIC_APP_URL
```

Ensure callback/webhook URLs match the new domain.

### Telegram says not configured
Current code expects:

```txt
TELEGRAM_BOT_TOKEN
TELEGRAM_ADMIN_GROUP_CHAT_ID
TELEGRAM_CHANNEL_CHAT_ID
```

Older Vercel variables without `_CHAT_` may need to be renamed on the new host.

### Google button disabled
Set:

```txt
VITE_ENABLE_GOOGLE_OAUTH=true
```

Also configure Google provider inside Supabase.

### Firebase notifications not configured
Set all `VITE_FIREBASE_*` values and ensure `/firebase-messaging-sw.js` is served from public root.

## Important migration warning

Secrets and live data are not in GitHub. You must separately copy:

- Environment variable values from Vercel.
- Supabase database rows.
- Supabase Storage files.
- Paystack settings/webhook URLs.
- Telegram bot/channel/group setup.
- DNS/domain settings.
