# Migration Guide: Moving EazyXPro Away From Vercel

This guide explains how to move EazyXPro Chart Scanner to another platform while preserving code, database, authentication, payments, Telegram, AI, reviews, and domain access.

## Final migration source

Use this branch unless PR #4 has been merged into `main`:

```txt
Branch: vercel-agent/control-cleanup-fixes
```

Do not migrate from the older Vercel production deployment. Production was behind the latest branch.

## What GitHub contains

GitHub contains:

- Application source code.
- TanStack Start routes and API routes.
- Admin dashboard.
- AI scanner and re-entry logic.
- Paystack integration code.
- Telegram integration code.
- Firebase Web Push client code.
- SQL migration files.
- Static assets.
- Documentation and `.env.example`.

GitHub does not contain:

- Secret environment variable values.
- Supabase database rows.
- Supabase Auth users.
- Supabase Storage files.
- Paystack transaction records.
- Telegram bot ownership.
- Domain registrar ownership data.

## Migration overview

1. Freeze changes on Vercel.
2. Clone GitHub branch `vercel-agent/control-cleanup-fixes`.
3. Copy environment variable values from Vercel dashboard.
4. Export Supabase database and storage.
5. Choose new hosting architecture.
6. Recreate secrets/config on new host.
7. Restore database and storage.
8. Deploy app.
9. Update Paystack callback/webhook URLs.
10. Update Telegram/Firebase/Supabase auth redirect URLs.
11. Point domain DNS to new host.
12. Test every feature.

## Step 1: Clone the project

```bash
git clone <your-github-repo-url>
cd strategy-mentor-ai
git checkout vercel-agent/control-cleanup-fixes
npm install
```

If PR #4 is merged later, use `main` instead.

## Step 2: Copy environment variables

Open Vercel Dashboard → Project → Settings → Environment Variables.

Copy every value into the new host. Use `.env.example` as the checklist.

Important: Vercel will not show some sensitive values after creation. If a value cannot be viewed, rotate/regenerate it at the provider:

- Supabase keys: Supabase Project Settings → API.
- Gemini key: Google AI Studio.
- Paystack keys: Paystack Dashboard.
- Telegram bot token: BotFather, or regenerate if lost.
- Firebase values: Firebase Project Settings.

## Step 3: Export Supabase database

If keeping Supabase, you do not need to move database data. Just keep the same Supabase project and copy env vars.

If moving away from Supabase:

1. Export Postgres database from Supabase.
2. Export Auth users if supported by your new auth provider.
3. Export Storage bucket `strategy-docs`.
4. Recreate equivalent tables, policies, and storage on the new provider.

Recommended: keep Supabase during the first hosting migration to reduce risk.

## Step 4: Run SQL migrations

For a new Supabase project, run files in `supabase/migrations` in filename order.

For a repaired/existing Supabase project, run:

```txt
supabase/migrations/20260720111500_repair_production_schema.sql
```

Where to run:

1. Supabase Dashboard.
2. SQL Editor.
3. New Query.
4. Paste SQL.
5. Run.

This migration includes final columns for:

- Maintenance Mode.
- Publish Mode.
- Maintenance access mode.
- Trial picture limit.
- Re-entry access toggles.
- Optional note access toggles.
- Review country/rating metadata.
- Telegram signal break-even/explanation fields.
- Recommended brokers.



## Complete final SQL to paste into Supabase

The complete final repair SQL is included below so you can copy it directly from this guide. It is also committed as:

```txt
supabase/migrations/20260720111500_repair_production_schema.sql
```

For an existing EazyXPro Supabase project, run this SQL once in Supabase SQL Editor. It is designed to be safe to run more than once because it uses `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` and avoids destructive drops.

```sql
-- Consolidated production repair migration.
-- Safe to run more than once: all destructive operations are avoided.

CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  maintenance_mode boolean NOT NULL DEFAULT false,
  publish_mode boolean NOT NULL DEFAULT true,
  maintenance_access_mode text NOT NULL DEFAULT 'admins' CHECK (maintenance_access_mode IN ('everyone', 'paid', 'trial', 'admins')),
  trial_enabled boolean NOT NULL DEFAULT true,
  trial_days integer NOT NULL DEFAULT 3,
  trial_scan_limit_daily integer DEFAULT 5,
  trial_scan_limit_total integer,
  trial_picture_limit_daily integer DEFAULT 1,
  reentry_access_trial boolean NOT NULL DEFAULT false,
  reentry_access_pro boolean NOT NULL DEFAULT false,
  reentry_access_elite boolean NOT NULL DEFAULT true,
  reentry_access_admin boolean NOT NULL DEFAULT true,
  mentor_note_access_trial boolean NOT NULL DEFAULT true,
  mentor_note_access_pro boolean NOT NULL DEFAULT true,
  mentor_note_access_elite boolean NOT NULL DEFAULT true,
  mentor_note_access_admin boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

INSERT INTO public.app_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings service role only" ON public.app_settings;
CREATE POLICY "app_settings service role only" ON public.app_settings
  FOR ALL USING (false) WITH CHECK (false);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_unlimited_scans boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_code text NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS retention_delete_after timestamptz NULL,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS trial_selected_plan text NULL;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS maintenance_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS publish_mode boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS maintenance_access_mode text NOT NULL DEFAULT 'admins',
  ADD COLUMN IF NOT EXISTS trial_picture_limit_daily integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS reentry_access_trial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reentry_access_pro boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reentry_access_elite boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reentry_access_admin boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS mentor_note_access_trial boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS mentor_note_access_pro boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS mentor_note_access_elite boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS mentor_note_access_admin boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.scan_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NULL,
  entitlement_type text NOT NULL CHECK (entitlement_type IN ('free_trial', 'scan_pack', 'pro', 'elite', 'admin')),
  scans_total int NULL,
  scans_used int NOT NULL DEFAULT 0,
  daily_limit int NULL,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  provider text NOT NULL DEFAULT 'paystack',
  provider_reference text UNIQUE,
  product_code text NOT NULL,
  amount_usd numeric(10,2) NOT NULL,
  amount_zar numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  verified_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  refund_terms_accepted_at timestamptz NULL
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_device_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fingerprint_hash text NOT NULL,
  ip_address text,
  user_agent text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint_hash)
);

GRANT SELECT ON public.scan_entitlements TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
GRANT ALL ON public.scan_entitlements TO service_role;
GRANT ALL ON public.payments TO service_role;
GRANT ALL ON public.security_events TO service_role;
GRANT ALL ON public.user_activity TO service_role;
GRANT ALL ON public.user_device_signals TO service_role;

ALTER TABLE public.scan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_device_signals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own entitlements" ON public.scan_entitlements;
CREATE POLICY "users read own entitlements" ON public.scan_entitlements
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "users read own payments" ON public.payments;
CREATE POLICY "users read own payments" ON public.payments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "user_device_signals service role only" ON public.user_device_signals;
CREATE POLICY "user_device_signals service role only" ON public.user_device_signals
  FOR ALL USING (false) WITH CHECK (false);


CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL,
  email text NULL,
  display_name text NULL,
  plan_label text NOT NULL DEFAULT 'Free Trial',
  comment text NULL,
  image_urls text[] NOT NULL DEFAULT '{}',
  country_code text NULL,
  country_name text NULL,
  country_flag text NULL,
  rating integer NOT NULL DEFAULT 5,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  telegram_admin_message_id text NULL,
  telegram_channel_message_id text NULL,
  reviewed_by uuid NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.testimonials
  ADD COLUMN IF NOT EXISTS country_code text NULL,
  ADD COLUMN IF NOT EXISTS country_name text NULL,
  ADD COLUMN IF NOT EXISTS country_flag text NULL,
  ADD COLUMN IF NOT EXISTS rating integer NOT NULL DEFAULT 5;

CREATE TABLE IF NOT EXISTS public.testimonial_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  testimonial_id uuid NOT NULL REFERENCES public.testimonials(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (testimonial_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.telegram_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id uuid NULL REFERENCES public.analyses(id) ON DELETE SET NULL,
  pair text NULL,
  timeframe text NULL,
  direction text NULL,
  entry_zone text NULL,
  break_even text NULL,
  stop_loss text NULL,
  tp1 text NULL,
  tp2 text NULL,
  tp3 text NULL,
  confidence int NULL,
  strategy text NULL,
  explanation text NULL,
  chart_image_url text NULL,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('pending', 'published', 'tp1_hit', 'tp2_hit', 'full_target_hit', 'stop_loss_hit', 'still_running')),
  telegram_message_id text NULL,
  published_by uuid NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.telegram_signals
  ADD COLUMN IF NOT EXISTS break_even text NULL,
  ADD COLUMN IF NOT EXISTS explanation text NULL;

CREATE TABLE IF NOT EXISTS public.telegram_signal_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id uuid NOT NULL REFERENCES public.telegram_signals(id) ON DELETE CASCADE,
  status text NOT NULL,
  telegram_message_id text NULL,
  created_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.testimonials TO anon, authenticated;
GRANT SELECT ON public.telegram_signals TO authenticated;
GRANT ALL ON public.testimonials TO service_role;
GRANT ALL ON public.testimonial_reactions TO service_role;
GRANT ALL ON public.telegram_signals TO service_role;
GRANT ALL ON public.telegram_signal_updates TO service_role;

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonial_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_signal_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "approved testimonials are public" ON public.testimonials;
CREATE POLICY "approved testimonials are public" ON public.testimonials
  FOR SELECT USING (status = 'approved');

DROP POLICY IF EXISTS "authenticated can read signals" ON public.telegram_signals;
CREATE POLICY "authenticated can read signals" ON public.telegram_signals
  FOR SELECT TO authenticated USING (true);


CREATE TABLE IF NOT EXISTS public.recommended_brokers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  logo_url text NULL,
  description text NOT NULL,
  feature_1 text NULL,
  feature_2 text NULL,
  feature_3 text NULL,
  referral_url text NOT NULL,
  referral_code text NULL,
  enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.broker_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NULL REFERENCES public.recommended_brokers(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('impression', 'click')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS recommended_brokers_name_key
  ON public.recommended_brokers (name);

INSERT INTO public.recommended_brokers (name, description, feature_1, feature_2, feature_3, referral_url, referral_code, enabled, sort_order)
VALUES
  ('Weltrade', 'Open a trading account through the official EazyXPro referral link and use the partner code when required.', 'Fast Execution', 'EA / Bot Friendly', 'EazyXPro Partner Code', 'https://track.gowt.me/visit/?bta=45311&brand=weltrade', 'CX45311', true, 1),
  ('XM', 'Open a trading account through the official EazyXPro referral link and copy the partner code for manual entry if requested.', 'Global Broker', 'Fast Setup', 'EazyXPro Partner Code', 'https://affs.click/6JhJL', 'CP9J6', true, 2)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  feature_1 = EXCLUDED.feature_1,
  feature_2 = EXCLUDED.feature_2,
  feature_3 = EXCLUDED.feature_3,
  referral_url = EXCLUDED.referral_url,
  referral_code = EXCLUDED.referral_code,
  enabled = EXCLUDED.enabled,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

GRANT SELECT ON public.recommended_brokers TO anon, authenticated;
GRANT ALL ON public.recommended_brokers TO service_role;
GRANT ALL ON public.broker_events TO service_role;

ALTER TABLE public.recommended_brokers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broker_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enabled brokers are public" ON public.recommended_brokers;
CREATE POLICY "enabled brokers are public" ON public.recommended_brokers
  FOR SELECT USING (enabled = true);

DROP POLICY IF EXISTS "broker events service role only" ON public.broker_events;
CREATE POLICY "broker events service role only" ON public.broker_events
  FOR ALL USING (false) WITH CHECK (false);
```

## Step 5: Choose a new hosting architecture

The app is not a static-only site. It has server routes:

- `/api/analyze`
- `/api/paystack-*`
- `/api/testimonials`
- `/api/signals`
- `/api/admin-*`
- `/api/documents`
- `/api/app-status`

Firebase Hosting alone is not enough. Use:

- Firebase Hosting + Cloud Run, or
- Firebase Hosting + Cloud Functions, or
- Another Node SSR host.

## Step 6: Firebase Hosting + Cloud Run option

Recommended Firebase-style path:

1. Create Firebase project.
2. Enable Hosting.
3. Create Cloud Run service for the Node/TanStack app.
4. Build app:

```bash
npm run build
```

5. Deploy server output to Cloud Run according to TanStack Start adapter/runtime support.
6. Add Firebase Hosting rewrites to send all app traffic to Cloud Run.
7. Put server secrets in Google Secret Manager or Cloud Run env vars.
8. Put public `VITE_*` values into build-time env before building.
9. Deploy.

## Step 7: Reconnect Supabase

Set:

```txt
SUPABASE_URL
VITE_SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_PROJECT_ID
VITE_SUPABASE_PROJECT_ID
```

Then update Supabase Auth URLs:

- Site URL: `https://your-new-domain.com`
- Redirect URLs:
  - `https://your-new-domain.com`
  - `https://your-new-domain.com/auth`
  - any preview/staging URL you use

## Step 8: Reconnect Gemini AI

Set:

```txt
GEMINI_API_KEY
GEMINI_MODEL=gemini-2.0-flash
```

Test:

- Chart scanner.
- Strategy PDF extraction.
- Re-entry scan.

## Step 9: Reconnect Paystack

Set:

```txt
PAYSTACK_SECRET_KEY
PAYSTACK_SECRET_KEY_TEST
PAYSTACK_CURRENCY
USD_TO_ZAR_RATE
PAYSTACK_WEBHOOK_SECRET
APP_URL
VITE_PUBLIC_APP_URL
```

Update Paystack dashboard:

```txt
Callback URL: https://your-new-domain.com/api/paystack-callback
Webhook URL:  https://your-new-domain.com/api/paystack-webhook
```

Run a test checkout before switching live traffic.

## Step 10: Reconnect Telegram

Set:

```txt
TELEGRAM_BOT_TOKEN
TELEGRAM_ADMIN_GROUP_CHAT_ID
TELEGRAM_CHANNEL_CHAT_ID
```

Make sure the bot is admin in:

- Private admin group.
- Official public channel.

Test:

- Telegram Integration page.
- Pending testimonial notification.
- Approve testimonial.
- Send signal to Telegram.

## Step 11: Reconnect Google OAuth

Google OAuth is controlled by Supabase Auth.

1. Open Supabase Authentication → Providers.
2. Enable Google.
3. Add Google client ID/secret.
4. Update Google OAuth redirect URL from Supabase.
5. Set:

```txt
VITE_ENABLE_GOOGLE_OAUTH=true
```

6. Rebuild/redeploy.

## Step 12: Reconnect Firebase Web Push

Set:

```txt
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_VAPID_KEY
```

Make sure `public/firebase-messaging-sw.js` is deployed at:

```txt
https://your-new-domain.com/firebase-messaging-sw.js
```

## Step 13: Move the custom domain

Domain: `rfgchartscanner.online`

The domain is registered through Vercel under your team. You do not need to buy it again.

Options:

1. Keep domain registration at Vercel and change DNS records to your new host.
2. Transfer the domain registration to another registrar.

For fastest migration, keep registration and update DNS.

Typical DNS changes:

- Remove Vercel ALIAS/CNAME records.
- Add the new host's A/CNAME/ALIAS records.
- Wait for DNS propagation.
- Let the new host issue TLS certificate.

## Step 14: Final smoke test

Test these before announcing launch:

- Home page loads.
- Auth email/password works.
- Google sign-in works.
- Scanner works with Gemini.
- Re-entry flow works.
- Admin dashboard loads.
- Maintenance Mode works.
- Publish Mode works.
- Trial settings save.
- Member actions work.
- Strategy upload and approval work.
- AI Knowledge shows enabled strategies.
- Paystack test payment works.
- Telegram send signal works.
- Testimonial submission and approval works.
- Reviews show country/rating/screenshots.
- Recommended Broker popup works.
- Firebase notification config reports correctly.

## Rollback plan

Before changing DNS, keep the Vercel domain assignment active. If the new host fails:

1. Restore DNS records to Vercel.
2. Keep the old Supabase project unchanged.
3. Continue using the last Vercel production deployment while debugging.

## Final migration checklist

- [ ] Branch `vercel-agent/control-cleanup-fixes` cloned.
- [ ] `.env.example` copied to new host with real values.
- [ ] SQL migrations applied.
- [ ] Supabase Auth URLs updated.
- [ ] Paystack callback/webhook updated.
- [ ] Telegram bot/chat IDs verified.
- [ ] Gemini key has credits.
- [ ] Firebase web config set.
- [ ] App builds successfully.
- [ ] Domain DNS updated.
- [ ] TLS certificate issued.
- [ ] All smoke tests passed.
