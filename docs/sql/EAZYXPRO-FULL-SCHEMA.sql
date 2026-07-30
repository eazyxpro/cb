-- ============================================================
-- EazyXPro — full production database script
-- Run top to bottom on a FRESH database (Supabase SQL editor).
-- Safe to re-run: everything is IF NOT EXISTS / OR REPLACE.
-- ============================================================

-- ---------- 1. Types ----------
DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('super_admin','admin','user'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.approval_status AS ENUM ('pending','approved','rejected','suspended'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 2. Profiles ----------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  email text,
  full_name text,
  avatar_url text,
  status public.approval_status NOT NULL DEFAULT 'approved',
  plan public.member_plan NOT NULL DEFAULT 'free_trial',
  signals_access boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Older installations already have profiles but not subscription columns.
-- Add these before the signals policies below reference p.plan.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- ---------- 3. Roles ----------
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
    'karabojosephmaledu@gmail.com',
    'richforeverglobal@gmail.com'
  );
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (NEW.id, NEW.email,
          COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
          NEW.raw_user_meta_data->>'avatar_url', 'approved')
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, updated_at = now();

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
  IF target_email IN ('eazyxpro@gmail.com','karabojosephmaledu@gmail.com') THEN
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
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.strategy_documents TO service_role;
ALTER TABLE public.strategy_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "no direct client access to strategy docs" ON public.strategy_documents;
CREATE POLICY "no direct client access to strategy docs" ON public.strategy_documents
FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- ---------- 8. Analyses (scans) ----------
CREATE TABLE IF NOT EXISTS public.analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  pair text,
  mode text,
  image_count integer NOT NULL DEFAULT 0,
  result_json jsonb NOT NULL,
  verdict text NOT NULL,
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

-- ---------- 9. Signals (in-app, replaces Telegram) ----------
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

-- ---------- 10. Announcements ----------
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  description text,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.announcements TO anon, authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements
FOR SELECT TO anon, authenticated USING (active = true);

-- ---------- 11. Reviews ----------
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

-- ---------- 12. App settings + AI logs (admin only) ----------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  gemini_api_key text,
  gemini_model text,
  ai_providers jsonb NOT NULL DEFAULT '{}',
  free_trial_signals_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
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

-- ---------- 13. Storage bucket for strategy PDFs ----------
INSERT INTO storage.buckets (id, name, public) VALUES ('strategy-docs','strategy-docs', false)
ON CONFLICT (id) DO NOTHING;

-- ---------- 14. updated_at triggers ----------
DO $$ DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','strategies','signals','announcements'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at()', t);
  END LOOP;
END $$;

-- ============================================================
-- DONE. Sign in with Google once with eazyxpro@gmail.com and you
-- are automatically super admin.
-- ============================================================
