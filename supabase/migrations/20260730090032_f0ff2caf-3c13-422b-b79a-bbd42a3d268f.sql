-- ============ PROFILES: restore billing/trial columns ============
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_code text NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS has_unlimited_scans boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scans_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retention_delete_after timestamptz;

-- ============ ANNOUNCEMENTS: restore admin columns ============
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- ============ PAYMENTS ============
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text,
  provider text NOT NULL DEFAULT 'paystack',
  provider_reference text UNIQUE,
  product_code text NOT NULL,
  amount_usd numeric,
  amount_zar numeric,
  status text NOT NULL DEFAULT 'pending',
  refund_terms_accepted_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own payments" ON public.payments;
CREATE POLICY "users read own payments" ON public.payments
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ============ SCAN ENTITLEMENTS ============
CREATE TABLE IF NOT EXISTS public.scan_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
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
CREATE POLICY "users read own entitlements" ON public.scan_entitlements
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ============ TESTIMONIALS ============
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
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
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (testimonial_id, user_id)
);
GRANT SELECT ON public.testimonial_reactions TO anon, authenticated;
GRANT ALL ON public.testimonial_reactions TO service_role;
ALTER TABLE public.testimonial_reactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads reactions" ON public.testimonial_reactions;
CREATE POLICY "anyone reads reactions" ON public.testimonial_reactions
  FOR SELECT TO anon, authenticated USING (true);

-- ============ ADMIN AUDIT / ABUSE ============
CREATE TABLE IF NOT EXISTS public.user_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  target_user_id uuid,
  action text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.user_activity TO service_role;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_activity_no_client_access" ON public.user_activity;
CREATE POLICY "user_activity_no_client_access" ON public.user_activity
  FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  user_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_events TO service_role;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "security_events_no_client_access" ON public.security_events;
CREATE POLICY "security_events_no_client_access" ON public.security_events
  FOR ALL TO authenticated USING (false) WITH CHECK (false);

CREATE TABLE IF NOT EXISTS public.user_device_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  fingerprint_hash text NOT NULL,
  ip_address text,
  user_agent text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint_hash)
);
GRANT ALL ON public.user_device_signals TO service_role;
ALTER TABLE public.user_device_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "device_signals_no_client_access" ON public.user_device_signals;
CREATE POLICY "device_signals_no_client_access" ON public.user_device_signals
  FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ============ PUSH SUBSCRIPTIONS ============
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fcm_token text NOT NULL UNIQUE,
  platform text NOT NULL DEFAULT 'web',
  enabled boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own push subs" ON public.push_subscriptions;
CREATE POLICY "users read own push subs" ON public.push_subscriptions
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ============ BROKERS / NEWS / INTAKES ============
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

CREATE TABLE IF NOT EXISTS public.broker_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid,
  event_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.broker_events TO service_role;
ALTER TABLE public.broker_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "broker_events_no_client_access" ON public.broker_events;
CREATE POLICY "broker_events_no_client_access" ON public.broker_events
  FOR ALL TO authenticated USING (false) WITH CHECK (false);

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

-- ============ updated_at triggers ============
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['payments','scan_entitlements','push_subscriptions','recommended_brokers','market_news','strategy_intakes']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at()', t);
  END LOOP;
END $$;