# Rich Forever Global Chart Scanner

Rich Forever Global Chart Scanner is a premium AI trading chart scanner built with TanStack Start, React, Supabase, Google Gemini, Paystack, Telegram, and Firebase Web Push. It reads uploaded chart screenshots through the RFG strategy vault and returns structured educational trade analysis, including entries, break-even guidance, targets, confidence, explanations, and re-entry workflow support.

This repository is migration-ready. The current migration branch is `vercel-agent/control-cleanup-fixes`.

## Features

- AI chart scanner for Forex, Gold, Indices, Crypto, Stocks, and any chart screenshot.
- RFG strategy vault and AI knowledge map.
- Break-even and re-entry workflow.
- Trial controls: enable/disable, trial days, scans per day, picture uploads per day.
- Maintenance Mode and Publish Mode.
- Maintenance access modes: everyone, paid members, trial users, or admins only.
- Admin dashboard with members, approvals, strategies, AI knowledge, billing analytics, testimonials, signals, API integration checks, recommended brokers, and settings.
- Admin member controls: promote/demote admin, ban/unban, delete, gift scans, deduct scans, upgrade/downgrade plans, unlimited scans.
- Super Admin protection for original owner accounts.
- Confirmation prompts for important admin actions.
- Paystack checkout, callback, webhook, subscription activation, scan packs, Pro, and Elite.
- Telegram bot integration for admin notifications, testimonials, and published AI signals.
- Testimonials/reviews with username, country selector, flag, rating, date, message, and up to six compressed screenshots.
- Recommended Broker popup and admin broker manager.
- Firebase Web Push configuration checks.
- Legal pages: Terms, Privacy, Risk Disclaimer, Refund Policy, About Us.
- Purple/black RFG visual theme and RFG favicon.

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
  components/AuthGate.tsx  Landing page, broker popup, review submission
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
cd strategy-mentor-ai
git checkout vercel-agent/control-cleanup-fixes
npm install
cp .env.example .env.local
npm run dev
```

## Production build and start

For Render or any Node server host:

```bash
npm install
npm run build
npm run start
```

Render settings:

```txt
Build Command: npm install && npm run build
Start Command: npm run start
```

`npm run build` creates Nitro's Node server output at `.output/server/index.mjs`; `npm run start` runs that server.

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
6. Enable Email/Password auth.
7. Enable Google provider if using Google login.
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

Google OAuth is handled by Supabase.

1. Create OAuth credentials in Google Cloud Console.
2. Add redirect URL from Supabase Auth provider settings.
3. Enable Google provider in Supabase Authentication → Providers.
4. Add client ID and secret in Supabase.
5. Set `VITE_ENABLE_GOOGLE_OAUTH=true` in your host.
6. Redeploy.
7. Test signup and login with Google.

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

Recommended migration source:

```bash
git checkout vercel-agent/control-cleanup-fixes
```

Current final branch head is documented in `MIGRATION.md` and the PR.

If you want `main` to be the migration source, resolve PR #4 conflicts and merge it first.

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
