-- ============================================================
-- Coyn Booster — full production database script
-- Run top to bottom in the Supabase SQL editor.
-- Safe to re-run: everything is IF NOT EXISTS / OR REPLACE.
-- After running, sign in with Google once and your email is
-- auto-promoted to super_admin if it is listed below.
-- ============================================================

-- ---------- 1. Types ----------
DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('super_admin','admin','user'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.approval_status AS ENUM ('pending','approved','rejected','suspended'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 2. Profiles (with all columns used by the app) ----------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  email text,
  full_name text,
  avatar_url text,
  status public.approval_status NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  plan public.member_plan NOT NULL DEFAULT 'free_trial',
  signals_access boolean NOT NULL DEFAULT false,
  plan_code text NOT NULL DEFAULT 'free_trial',
  subscription_status text NOT NULL DEFAULT 'none',
  subscription_expires_at timestamptz,
  trial_started_at timestamptz DEFAULT now(),
  trial_ends_at timestamptz,
  has_unlimited_scans boolean NOT NULL DEFAULT false,
  scans_used integer NOT NULL DEFAULT 0,
  retention_delete_after timestamptz
);

-- Add missing columns for older installs
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_code text NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS has_unlimited_scans boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scans_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retention_delete_after timestamptz;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- ---------- 3. Roles + helper functions ----------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read own roles" ON public.user_roles;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','super_admin'));
$$;

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user_id IS NOT NULL;
$$;

-- ---------- 4. Signup handler (auto profile + auto admin) ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'eazyxpro@gmail.com',
    'richforeverglobal@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com',
    '90371maledu@gmail.com'
  );
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (NEW.id, NEW.email,
          COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
          NEW.raw_user_meta_data->>'avatar_url', 'approved')
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    status = 'approved',
    updated_at = now();

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------- 5. Protect permanent super admins ----------
CREATE OR REPLACE FUNCTION public.protect_permanent_super_admins()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target_email text;
BEGIN
  SELECT lower(email) INTO target_email FROM public.profiles WHERE id = OLD.user_id;
  IF target_email IN ('eazyxpro@gmail.com','richforeverglobal@gmail.com','karabojosephmaledu@gmail.com') THEN
    RAISE EXCEPTION 'Permanent super admin roles cannot be changed';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS protect_super_admins ON public.user_roles;
CREATE TRIGGER protect_super_admins BEFORE DELETE OR UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.protect_permanent_super_admins();

-- ---------- 6. updated_at helper ----------
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- ---------- 7. Strategies + documents (the vault) ----------
CREATE TABLE IF NOT EXISTS public.strategies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  short_code text,
  category text,
  description text,
  weight integer NOT NULL DEFAULT 1,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.strategies TO authenticated;
GRANT ALL ON public.strategies TO service_role;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "signed in users read enabled strategies" ON public.strategies;
CREATE POLICY "signed in users read enabled strategies" ON public.strategies
FOR SELECT TO authenticated USING (enabled = true);

CREATE TABLE IF NOT EXISTS public.strategy_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id uuid NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  storage_path text,
  mime text,
  extracted_text text,
  extraction_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.strategy_documents TO service_role;
ALTER TABLE public.strategy_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "no direct client access to strategy docs" ON public.strategy_documents;
CREATE POLICY "no direct client access to strategy docs" ON public.strategy_documents
FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ---------- 8. Strategy intakes (for AI upload processing) ----------
CREATE TABLE IF NOT EXISTS public.strategy_intakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  filename text,
  mime text,
  storage_path text,
  extracted_text text,
  extraction_json jsonb,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.strategy_intakes TO service_role;
ALTER TABLE public.strategy_intakes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "strategy_intakes_no_client_access" ON public.strategy_intakes;
CREATE POLICY "strategy_intakes_no_client_access" ON public.strategy_intakes
FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ---------- 9. Analyses (scans) ----------
CREATE TABLE IF NOT EXISTS public.analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  pair text,
  mode text,
  image_count integer NOT NULL DEFAULT 0,
  result_json jsonb NOT NULL DEFAULT '{}',
  verdict text NOT NULL DEFAULT 'WAIT',
  confidence text,
  confidence_score integer,
  matched_strategy_id uuid,
  per_strategy_scores jsonb,
  outcome text,
  pnl_amount numeric,
  pnl_currency text,
  journal_notes text,
  request_hash text,
  image_fingerprints text[],
  parent_analysis_id uuid,
  analysis_kind text NOT NULL DEFAULT 'initial',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analyses TO authenticated;
GRANT ALL ON public.analyses TO service_role;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own analyses" ON public.analyses;
CREATE POLICY "users read own analyses" ON public.analyses FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "users insert own analyses" ON public.analyses;
CREATE POLICY "users insert own analyses" ON public.analyses FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "users delete own analyses" ON public.analyses;
CREATE POLICY "users delete own analyses" ON public.analyses FOR DELETE TO authenticated
USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

-- ---------- 10. Signals (in-app, replaces Telegram) ----------
CREATE TABLE IF NOT EXISTS public.signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair text NOT NULL,
  order_type text NOT NULL DEFAULT 'buy',
  entry text, stop_loss text, tp1 text, tp2 text, tp3 text,
  risk_note text, confidence integer, notes text, chart_url text,
  analysis_json jsonb,
  status text NOT NULL DEFAULT 'draft',
  audiences text[] NOT NULL DEFAULT '{}',
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;
ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals FOR SELECT TO authenticated
USING (status = 'published' AND EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.plan::text = ANY (signals.audiences)
));

CREATE TABLE IF NOT EXISTS public.signal_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id uuid NOT NULL REFERENCES public.signals(id) ON DELETE CASCADE,
  kind text NOT NULL,
  message text,
  analysis_json jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;
ALTER TABLE public.signal_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read updates of readable signals" ON public.signal_updates;
CREATE POLICY "members read updates of readable signals" ON public.signal_updates FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.signals s WHERE s.id = signal_updates.signal_id));

-- ---------- 11. Announcements ----------
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  description text,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  priority text NOT NULL DEFAULT 'normal',
  pinned boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz,
  expires_at timestamptz
);
GRANT SELECT ON public.announcements TO anon, authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements
FOR SELECT TO anon, authenticated USING (active = true);

-- ---------- 12. Testimonials ----------
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  email text,
  display_name text,
  plan_label text DEFAULT 'Free Trial',
  comment text,
  image_urls text[] NOT NULL DEFAULT '{}',
  country_code text,
  country_name text,
  country_flag text,
  rating integer NOT NULL DEFAULT 5,
  status text NOT NULL DEFAULT 'approved',
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.testimonials TO anon, authenticated;
GRANT ALL ON public.testimonials TO service_role;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads approved testimonials" ON public.testimonials;
CREATE POLICY "anyone reads approved testimonials" ON public.testimonials
FOR SELECT TO anon, authenticated USING (status = 'approved');

CREATE TABLE IF NOT EXISTS public.testimonial_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  testimonial_id uuid NOT NULL REFERENCES public.testimonials(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.testimonial_reactions TO anon, authenticated;
GRANT ALL ON public.testimonial_reactions TO service_role;
ALTER TABLE public.testimonial_reactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads reactions" ON public.testimonial_reactions;
CREATE POLICY "anyone reads reactions" ON public.testimonial_reactions
FOR SELECT TO anon, authenticated USING (true);

-- ---------- 13. Reviews (legacy public feed) ----------
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  avatar_url text,
  country_code text,
  comment text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reviews TO anon, authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone can read reviews" ON public.reviews;
CREATE POLICY "anyone can read reviews" ON public.reviews FOR SELECT TO anon, authenticated USING (true);

-- ---------- 14. Payments ----------
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  email text,
  provider text NOT NULL DEFAULT 'paystack',
  provider_reference text,
  product_code text NOT NULL,
  amount_usd numeric,
  amount_zar numeric,
  status text NOT NULL DEFAULT 'pending',
  refund_terms_accepted_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own payments" ON public.payments;
CREATE POLICY "users read own payments" ON public.payments FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ---------- 15. Scan entitlements ----------
CREATE TABLE IF NOT EXISTS public.scan_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  email text,
  entitlement_type text NOT NULL DEFAULT 'scan_pack',
  scans_total integer NOT NULL DEFAULT 0,
  scans_used integer NOT NULL DEFAULT 0,
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.scan_entitlements TO authenticated;
GRANT ALL ON public.scan_entitlements TO service_role;
ALTER TABLE public.scan_entitlements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own entitlements" ON public.scan_entitlements;
CREATE POLICY "users read own entitlements" ON public.scan_entitlements FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ---------- 16. Recommended brokers ----------
CREATE TABLE IF NOT EXISTS public.recommended_brokers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  logo_url text,
  description text,
  feature_1 text,
  feature_2 text,
  feature_3 text,
  referral_url text,
  referral_code text,
  enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.recommended_brokers TO anon, authenticated;
GRANT ALL ON public.recommended_brokers TO service_role;
ALTER TABLE public.recommended_brokers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads enabled brokers" ON public.recommended_brokers;
CREATE POLICY "anyone reads enabled brokers" ON public.recommended_brokers
FOR SELECT TO anon, authenticated USING (enabled = true);

-- ---------- 17. Market news ----------
CREATE TABLE IF NOT EXISTS public.market_news (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  summary text,
  kind text,
  impact text,
  scheduled_for timestamptz,
  source_url text,
  published boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.market_news TO anon, authenticated;
GRANT ALL ON public.market_news TO service_role;
ALTER TABLE public.market_news ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads published news" ON public.market_news;
CREATE POLICY "anyone reads published news" ON public.market_news
FOR SELECT TO anon, authenticated USING (published = true);

-- ---------- 18. App settings + AI logs (admin only) ----------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  gemini_api_key text,
  gemini_model text,
  ai_providers jsonb NOT NULL DEFAULT '{}',
  free_trial_signals_enabled boolean NOT NULL DEFAULT false
);
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings_admin_only" ON public.app_settings;
CREATE POLICY "app_settings_admin_only" ON public.app_settings FOR ALL TO authenticated USING (false) WITH CHECK (false);
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  purpose text, provider text, model text,
  success boolean NOT NULL DEFAULT false,
  failure_reason text, response_ms integer,
  input_tokens integer, output_tokens integer,
  estimated_cost numeric, attempt integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ai_logs TO service_role;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ai_logs_no_client_access" ON public.ai_logs;
CREATE POLICY "ai_logs_no_client_access" ON public.ai_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ---------- 19. Operational / security tables ----------
CREATE TABLE IF NOT EXISTS public.user_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  target_user_id uuid,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.user_activity TO service_role;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_activity_no_client_access" ON public.user_activity;
CREATE POLICY "user_activity_no_client_access" ON public.user_activity FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  user_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_events TO service_role;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "security_events_no_client_access" ON public.security_events;
CREATE POLICY "security_events_no_client_access" ON public.security_events FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.user_device_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fingerprint_hash text NOT NULL,
  ip_address text,
  user_agent text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.user_device_signals TO service_role;
ALTER TABLE public.user_device_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "device_signals_no_client_access" ON public.user_device_signals;
CREATE POLICY "device_signals_no_client_access" ON public.user_device_signals FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fcm_token text NOT NULL,
  platform text NOT NULL DEFAULT 'web',
  enabled boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_subscriptions_no_client_access" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_no_client_access" ON public.push_subscriptions FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.broker_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid,
  event_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.broker_events TO service_role;
ALTER TABLE public.broker_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "broker_events_no_client_access" ON public.broker_events;
CREATE POLICY "broker_events_no_client_access" ON public.broker_events FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ---------- 20. Seed the 18 Coyn Booster strategies ----------
INSERT INTO public.strategies (name, short_code, category, description, weight, enabled) VALUES
  ('Pulse Entry Strategy', 'PULSE', 'confluence', 'Disciplined return-to-zone entry framework. Waits for a confirmed push away from a Pulse Zone, a pullback back into it, and confirmation before triggering. Works as an additional confluence layer alongside all other enabled strategies.', 1, true),
  ('Smart Money Concepts', 'SMC', 'structure', 'BOS/CHoCH market structure with premium/discount pricing.', 3, true),
  ('Order Block Entry', 'OB', 'entry', 'Institutional order block mitigation entries.', 2, true),
  ('Fair Value Gap', 'FVG', 'entry', 'Imbalance fills used as precision entries.', 2, true),
  ('Liquidity Sweep', 'LIQ', 'liquidity', 'Stop-hunt sweeps of equal highs/lows before reversal.', 3, true),
  ('Break of Structure', 'BOS', 'structure', 'Trend continuation confirmed by structure breaks.', 2, true),
  ('Change of Character', 'CHOCH', 'structure', 'Early reversal signal at the end of a leg.', 2, true),
  ('Supply and Demand', 'SND', 'zones', 'Fresh supply/demand zone reactions.', 2, true),
  ('Support and Resistance', 'SR', 'zones', 'Classic horizontal level reactions.', 1, true),
  ('Trendline Break', 'TLB', 'patterns', 'Trendline breaks with retest confirmation.', 1, true),
  ('Chart Patterns', 'PATTERN', 'patterns', 'Head and shoulders, triangles, flags, wedges.', 1, true),
  ('Candlestick Confirmation', 'CANDLE', 'confirmation', 'Engulfing, pin bars and rejection candles.', 1, true),
  ('Fibonacci Retracement', 'FIB', 'confluence', '0.618/0.705 optimal trade entry zones.', 2, true),
  ('Moving Average Confluence', 'MA', 'confluence', 'Dynamic support/resistance and trend filter.', 1, true),
  ('RSI Divergence', 'RSI', 'momentum', 'Regular and hidden divergence for exhaustion.', 1, true),
  ('Multi Timeframe Alignment', 'MTF', 'confluence', 'HTF bias ladder aligned with LTF execution.', 3, true),
  ('Risk and Session Filter', 'SESSION', 'risk', 'London/New York session timing and risk validation.', 1, true),
  ('Candle Range Theory', 'CRT', 'liquidity', 'Previous-candle range liquidity raid followed by confirmation toward the opposite side of the range.', 2, true)
ON CONFLICT (name) DO UPDATE SET
  short_code = EXCLUDED.short_code,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  weight = EXCLUDED.weight,
  enabled = EXCLUDED.enabled;

-- ---------- 21. Storage bucket for strategy PDFs ----------
INSERT INTO storage.buckets (id, name, public) VALUES ('strategy-docs','strategy-docs', false)
ON CONFLICT (id) DO NOTHING;

-- ---------- 22. updated_at triggers ----------
DO $$ DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','strategies','signals','announcements','payments','scan_entitlements','recommended_brokers','market_news'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at()', t);
  END LOOP;
END $$;

-- ============================================================
-- DONE. Sign in with Google once and your admin email is
-- automatically promoted to super_admin.
-- ============================================================
