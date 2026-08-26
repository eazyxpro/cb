-- Eazy X Capital — Supabase setup (run once in the Supabase SQL Editor)
-- Auto-generated from supabase/migrations/ in timestamp order.


==================================================
-- FILE: 20260712124853_e060c5e5-a2d4-4fce-b35c-dcd4c1aece2c.sql
==================================================

CREATE TABLE public.strategies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  description TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategies TO anon, authenticated;
GRANT ALL ON public.strategies TO service_role;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read strategies" ON public.strategies FOR SELECT USING (true);
CREATE POLICY "public write strategies v1" ON public.strategies FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.strategy_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  strategy_id UUID NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  storage_path TEXT,
  mime TEXT,
  extracted_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategy_documents TO anon, authenticated;
GRANT ALL ON public.strategy_documents TO service_role;
ALTER TABLE public.strategy_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read docs" ON public.strategy_documents FOR SELECT USING (true);
CREATE POLICY "public write docs v1" ON public.strategy_documents FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.analyses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  pair TEXT,
  image_count INT NOT NULL DEFAULT 0,
  result_json JSONB NOT NULL,
  verdict TEXT NOT NULL,
  confidence TEXT,
  confidence_score INT,
  matched_strategy_id UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analyses TO anon, authenticated;
GRANT ALL ON public.analyses TO service_role;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read analyses" ON public.analyses FOR SELECT USING (true);
CREATE POLICY "public write analyses v1" ON public.analyses FOR ALL USING (true) WITH CHECK (true);

==================================================
-- FILE: 20260712124905_30dc3a02-b56a-4515-801f-5b6c5b69e9c5.sql
==================================================

DROP POLICY IF EXISTS "public write strategies v1" ON public.strategies;
DROP POLICY IF EXISTS "public write docs v1" ON public.strategy_documents;
DROP POLICY IF EXISTS "public write analyses v1" ON public.analyses;

REVOKE INSERT, UPDATE, DELETE ON public.strategies FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.strategy_documents FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.analyses FROM anon, authenticated;

==================================================
-- FILE: 20260714051952_ec177626-266c-43bb-8de9-f96a37c3bab0.sql
==================================================

CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin', 'user');
CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  avatar_url text,
  status public.approval_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin','super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND status = 'approved');
$$;

CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_profiles_updated
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  is_owner boolean := (lower(NEW.email) = 'richforeverglobal@gmail.com');
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    CASE WHEN is_owner THEN 'approved'::public.approval_status ELSE 'pending'::public.approval_status END
  ) ON CONFLICT (id) DO NOTHING;

  IF is_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "admins manage profiles" ON public.profiles FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "super_admin manages roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin'))
  WITH CHECK (public.has_role(auth.uid(),'super_admin'));

DROP POLICY IF EXISTS "public read strategies" ON public.strategies;
DROP POLICY IF EXISTS "public read docs" ON public.strategy_documents;
DROP POLICY IF EXISTS "public read analyses" ON public.analyses;

REVOKE ALL ON public.strategies FROM anon;
REVOKE ALL ON public.strategy_documents FROM anon;
REVOKE ALL ON public.analyses FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategies TO authenticated;
GRANT ALL ON public.strategies TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategy_documents TO authenticated;
GRANT ALL ON public.strategy_documents TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analyses TO authenticated;
GRANT ALL ON public.analyses TO service_role;

ALTER TABLE public.analyses ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE POLICY "approved users read strategies" ON public.strategies FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()) AND enabled = true);
CREATE POLICY "admins manage strategies" ON public.strategies FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "admins manage strategy docs" ON public.strategy_documents FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "users read own analyses" ON public.analyses FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "users insert own analyses" ON public.analyses FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "users delete own analyses" ON public.analyses FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "admins update analyses" ON public.analyses FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

==================================================
-- FILE: 20260714052011_fdf4c508-8cb3-46c1-ac33-b813a7dd30e7.sql
==================================================

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.is_approved(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_set_updated_at() FROM public, anon, authenticated;

==================================================
-- FILE: 20260714101400_1d95edab-e4b2-4263-8b1e-8dea7f5fb784.sql
==================================================

-- Storage policies for private strategy-docs bucket: admin-only
DROP POLICY IF EXISTS "admins read strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins insert strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins update strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins delete strategy-docs" ON storage.objects;

CREATE POLICY "admins read strategy-docs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins insert strategy-docs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins update strategy-docs"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()))
WITH CHECK (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins delete strategy-docs"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

==================================================
-- FILE: 20260714102236_fb17d882-47a4-4309-b556-50f8f7463d14.sql
==================================================

ALTER TABLE public.strategies
  ADD COLUMN IF NOT EXISTS short_code text,
  ADD COLUMN IF NOT EXISTS weight integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS strategies_short_code_unique
  ON public.strategies (lower(short_code))
  WHERE short_code IS NOT NULL;

DROP TRIGGER IF EXISTS strategies_set_updated_at ON public.strategies;
CREATE TRIGGER strategies_set_updated_at
  BEFORE UPDATE ON public.strategies
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS mode text,
  ADD COLUMN IF NOT EXISTS per_strategy_scores jsonb;

==================================================
-- FILE: 20260714105715_aca5116c-c35a-4d85-b699-005e5db8d88e.sql
==================================================

ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS outcome TEXT CHECK (outcome IN ('win','loss','open','breakeven')),
  ADD COLUMN IF NOT EXISTS pnl_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS pnl_currency TEXT CHECK (pnl_currency IN ('USD','ZAR','EUR','GBP','NGN')),
  ADD COLUMN IF NOT EXISTS journal_notes TEXT;

==================================================
-- FILE: 20260714112252_bf4f220d-e4bb-4d10-adb1-470e97acc05c.sql
==================================================
-- Fresh start: wipe all existing analyses (trading journal + scan history)
TRUNCATE TABLE public.analyses;

-- Reviews table for the public landing page
CREATE TABLE public.reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  avatar_url TEXT,
  country_code TEXT,
  comment TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.reviews TO anon;
GRANT SELECT ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Anyone (logged in or not) can read reviews
CREATE POLICY "anyone can read reviews"
  ON public.reviews FOR SELECT
  TO anon, authenticated
  USING (true);

-- Only the server (service_role via edge/serverfn) writes reviews.
-- No direct client insert policy: the /api/reviews endpoint validates and inserts.

==================================================
-- FILE: 20260714132343_94a5a7a2-a9f5-418e-b939-27767993629d.sql
==================================================
ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS request_hash text,
  ADD COLUMN IF NOT EXISTS image_fingerprints text[],
  ADD COLUMN IF NOT EXISTS parent_analysis_id uuid REFERENCES public.analyses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS analysis_kind text NOT NULL DEFAULT 'initial';

ALTER TABLE public.analyses
  DROP CONSTRAINT IF EXISTS analyses_analysis_kind_check;

ALTER TABLE public.analyses
  ADD CONSTRAINT analyses_analysis_kind_check CHECK (analysis_kind IN ('initial', 're_entry'));

CREATE INDEX IF NOT EXISTS analyses_user_request_hash_idx
  ON public.analyses(user_id, request_hash, created_at DESC)
  WHERE request_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS analyses_parent_analysis_id_idx
  ON public.analyses(parent_analysis_id, created_at DESC)
  WHERE parent_analysis_id IS NOT NULL;
==================================================
-- FILE: 20260714132856_9c6caad6-2524-49ca-af7f-f42cc79b052d.sql
==================================================
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO service_role;
==================================================
-- FILE: 20260714134335_fc115e6e-a7db-4533-bf3a-cc603e25ea7c.sql
==================================================
ALTER TABLE public.profiles ALTER COLUMN status SET DEFAULT 'approved';

UPDATE public.profiles
SET status = 'approved', updated_at = now()
WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_owner boolean := (lower(NEW.email) = 'richforeverglobal@gmail.com');
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'approved'::public.approval_status
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        status = 'approved'::public.approval_status,
        updated_at = now();

  IF is_owner THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
==================================================
-- FILE: 20260714165722_69961f40-6569-4052-9381-597e8411ee80.sql
==================================================
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO service_role;
==================================================
-- FILE: 20260714165823_8fd8ad95-8c00-42fd-8d46-d13fd0c1f36a.sql
==================================================
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "admins manage profiles" ON public.profiles;
DROP POLICY IF EXISTS "read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "super_admin manages roles" ON public.user_roles;
DROP POLICY IF EXISTS "approved users read enabled strategies" ON public.strategies;
DROP POLICY IF EXISTS "admins manage strategies" ON public.strategies;
DROP POLICY IF EXISTS "admins manage strategy docs" ON public.strategy_documents;
DROP POLICY IF EXISTS "own analyses read" ON public.analyses;
DROP POLICY IF EXISTS "own analyses insert" ON public.analyses;
DROP POLICY IF EXISTS "admins update analyses" ON public.analyses;

CREATE POLICY "own profile read" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

CREATE POLICY "read own roles" ON public.user_roles
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "signed in users read enabled strategies" ON public.strategies
FOR SELECT TO authenticated
USING (enabled = true);

CREATE POLICY "own analyses read" ON public.analyses
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "own analyses insert" ON public.analyses
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO service_role;
==================================================
-- FILE: 20260714165852_fda03699-57bc-4fe7-9455-731a8ac049c3.sql
==================================================
CREATE POLICY "no direct client access to strategy docs" ON public.strategy_documents
FOR ALL TO authenticated
USING (false)
WITH CHECK (false);
==================================================
-- FILE: 20260715072337_4ffd7c82-6512-40e2-b50c-e9f7f56748df.sql
==================================================

-- 1. Update handle_new_user to auto-admin the three emails (plus the existing owner)
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'richforeverglobal@gmail.com',
    '90371maledu@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com'
  );
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'approved'::public.approval_status
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        status = 'approved'::public.approval_status,
        updated_at = now();

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

-- 2. Backfill: grant admin + super_admin to any existing profile matching the three emails
INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'super_admin'::public.app_role
FROM public.profiles p
WHERE lower(p.email) IN ('90371maledu@gmail.com', 'karabojosephmaledu@gmail.com', 'k4yddu@gmail.com')
ON CONFLICT DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'admin'::public.app_role
FROM public.profiles p
WHERE lower(p.email) IN ('90371maledu@gmail.com', 'karabojosephmaledu@gmail.com', 'k4yddu@gmail.com')
ON CONFLICT DO NOTHING;

-- 3. Seed the Pulse Entry Strategy (only if not already present)
INSERT INTO public.strategies (name, category, description, short_code, weight, enabled)
SELECT
  'Pulse Entry Strategy',
  'Confluence',
  'Disciplined return-to-zone entry framework. Waits for a confirmed push away from a Pulse Zone, a pullback back into it, and confirmation before triggering. Works as an additional confluence layer alongside all other enabled strategies.',
  'PULSE',
  1,
  true
WHERE NOT EXISTS (SELECT 1 FROM public.strategies WHERE lower(name) = 'pulse entry strategy');

-- 4. Seed the Pulse Entry knowledge document (idempotent by title)
INSERT INTO public.strategy_documents (strategy_id, kind, title, mime, extracted_text)
SELECT
  s.id,
  'note',
  'Pulse Entry Strategy — Full Ruleset',
  'text/plain',
$doc$PULSE ENTRY STRATEGY — FULL RULESET

Purpose
This is an ADDITIONAL confluence strategy. It never replaces any other uploaded strategy. It must work TOGETHER with every other enabled strategy to strengthen or invalidate a trade decision.

Core Principle
Markets do not move in straight lines. They move in cycles: push, pullback, push, pullback. The AI must NEVER chase the push. Instead, it must wait for the pullback back into a well-defined zone before considering entry.

Pulse Zone Detection
A Pulse Zone is a price area that has produced repeated market reaction. Identify one when any of the following are present:
- Multiple reactions off the same horizontal area
- Repeated rejection candles
- Clear buying or selling interest (visible absorption / wicks / long-body reactions)
- Prior swing highs / swing lows
- Administrator-drawn horizontal levels on the chart (these have the HIGHEST priority)
- Higher-timeframe reaction areas
- Zones defined by other uploaded strategies (supply/demand, order block, FVG, liquidity, etc.)

Combine confirmations rather than relying on any single one. Never mistake an MT5 Bid / Ask price line for a manually drawn horizontal level.

Wait for the Push
The AI must first confirm price has made a CLEAR push away from the Pulse Zone with visible momentum. Never recommend an entry just because price is pushing strongly.

Wait for the Return
After a confirmed push, wait for price to return toward the Pulse Zone. The return is the opportunity. The strategy trades the RETURN, not the breakout.

Fake Pulse Detection
A Fake Pulse is a shallow break beyond the zone that entices premature entries and traps momentum traders. If price has not returned to the Pulse Zone yet, classify the setup as a Fake Pulse and DO NOT generate an entry. Advise the user to wait for the proper return.

True Pulse Entry — All Conditions Required
A True Pulse Entry is only valid when ALL of the following are true:
1. A valid Pulse Zone exists.
2. Price makes a clear push away from the zone.
3. Price returns to the Pulse Zone.
4. Price shows confirmation INSIDE the Pulse Zone. Acceptable confirmations (any that appear in the uploaded strategy documents):
   - Rejection candles (pin bars, engulfing, hammer, shooting star)
   - Market structure confirmation
   - Break and Retest
   - Liquidity reaction (sweep and reclaim)
   - Break of Structure (BOS)
   - Change of Character (CHoCH)
   - Trend confirmation
   - Volume confirmation when visible
   - Any additional confirmation defined by other uploaded strategies

Only after these confirmations align may the AI generate a trade entry.

Buying Example
- Identify an important Pulse Zone below current price.
- Wait for price to push upward, away from the zone.
- Wait for price to retrace back INTO the Pulse Zone.
- Look for confirmation inside the zone.
- Generate the BUY entry with defined SL below the zone and TP into the next liquidity area.

Selling Example
- Identify an important Pulse Zone above current price.
- Wait for price to push downward, away from the zone.
- Wait for price to retrace back INTO the Pulse Zone.
- Look for confirmation inside the zone.
- Generate the SELL entry with defined SL above the zone and TP into the next liquidity area.

Confluence Integration
Pulse Entry NEVER works alone. It increases confidence only when combined with confirmations from other uploaded strategies. The more strategies that align, the higher the confidence score.

Analysis Output
When Pulse Entry contributes to the final decision, add these items to the confluence list (only the ones actually present):
- Pulse Zone Identified
- Valid Push Detected
- Pullback Into Pulse Zone
- True Pulse Entry Confirmed
- Break and Retest
- Higher Timeframe Zone Alignment
- BOS Confirmed
- Trend Alignment
- Rejection Candle in Zone
- Liquidity Sweep Reclaimed

Trading Philosophy
Do not chase the move. Wait for the return. The highest-probability entries occur after price returns to an important area and confirms continuation.$doc$
FROM public.strategies s
WHERE lower(s.name) = 'pulse entry strategy'
  AND NOT EXISTS (
    SELECT 1 FROM public.strategy_documents d
    WHERE d.strategy_id = s.id AND d.title = 'Pulse Entry Strategy — Full Ruleset'
  );

==================================================
-- FILE: 20260717100000_telegram_testimonials_signals.sql
==================================================
CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL,
  email TEXT NULL,
  display_name TEXT NULL,
  plan_label TEXT NOT NULL DEFAULT 'Free Trial',
  comment TEXT NULL,
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  telegram_admin_message_id TEXT NULL,
  telegram_channel_message_id TEXT NULL,
  reviewed_by UUID NULL,
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.telegram_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NULL REFERENCES public.analyses(id) ON DELETE SET NULL,
  pair TEXT NULL,
  timeframe TEXT NULL,
  direction TEXT NULL,
  entry_zone TEXT NULL,
  stop_loss TEXT NULL,
  tp1 TEXT NULL,
  tp2 TEXT NULL,
  tp3 TEXT NULL,
  confidence INT NULL,
  strategy TEXT NULL,
  chart_image_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('pending', 'published', 'tp1_hit', 'tp2_hit', 'full_target_hit', 'stop_loss_hit', 'still_running')),
  telegram_message_id TEXT NULL,
  published_by UUID NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.telegram_signal_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id UUID NOT NULL REFERENCES public.telegram_signals(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  telegram_message_id TEXT NULL,
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.testimonials TO anon, authenticated;
GRANT SELECT ON public.telegram_signals TO authenticated;
GRANT ALL ON public.testimonials TO service_role;
GRANT ALL ON public.telegram_signals TO service_role;
GRANT ALL ON public.telegram_signal_updates TO service_role;

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_signal_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "approved testimonials are public" ON public.testimonials;
CREATE POLICY "approved testimonials are public" ON public.testimonials
  FOR SELECT USING (status = 'approved');

DROP POLICY IF EXISTS "authenticated can read signals" ON public.telegram_signals;
CREATE POLICY "authenticated can read signals" ON public.telegram_signals
  FOR SELECT TO authenticated USING (true);

==================================================
-- FILE: 20260717103000_production_billing_access_retention.sql
==================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_unlimited_scans BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_code TEXT NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS retention_delete_after TIMESTAMPTZ NULL;

CREATE TABLE IF NOT EXISTS public.scan_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NULL,
  entitlement_type TEXT NOT NULL CHECK (entitlement_type IN ('free_trial', 'scan_pack', 'pro', 'elite', 'admin')),
  scans_total INT NULL,
  scans_used INT NOT NULL DEFAULT 0,
  daily_limit INT NULL,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until TIMESTAMPTZ NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'paystack',
  provider_reference TEXT UNIQUE,
  product_code TEXT NOT NULL,
  amount_usd NUMERIC(10,2) NOT NULL,
  amount_zar NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  verified_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.scan_entitlements TO authenticated;
GRANT SELECT ON public.payments TO authenticated;
GRANT ALL ON public.scan_entitlements TO service_role;
GRANT ALL ON public.payments TO service_role;
GRANT ALL ON public.security_events TO service_role;
GRANT ALL ON public.user_activity TO service_role;

ALTER TABLE public.scan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users read own entitlements" ON public.scan_entitlements;
CREATE POLICY "users read own entitlements" ON public.scan_entitlements
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "users read own payments" ON public.payments;
CREATE POLICY "users read own payments" ON public.payments
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

==================================================
-- FILE: 20260719120000_registered_trial_system.sql
==================================================
-- 018: Registered-user free trial system (admin-configurable) + device signal log.
-- Additive only: no existing table, column, or row is dropped or altered destructively.

-- 1. Singleton settings row admins control from the dashboard. No code change
--    needed to enable/disable the trial or change its length/limits later.
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  trial_enabled boolean NOT NULL DEFAULT true,
  trial_days integer NOT NULL DEFAULT 3,
  trial_scan_limit_daily integer DEFAULT 5,
  trial_scan_limit_total integer,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings service role only" ON public.app_settings;
CREATE POLICY "app_settings service role only" ON public.app_settings
  FOR ALL USING (false) WITH CHECK (false);
-- All reads/writes go through server routes using the service-role client
-- (same pattern as every other admin-managed table in this project).

INSERT INTO public.app_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 2. Trial window lives on the profile itself.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;

-- 3. Layered abuse signal: which device(s) each account has scanned from.
--    Used to FLAG (never silently block) likely trial-abuse patterns for
--    admin review — a shared fingerprint across several trial accounts.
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

CREATE INDEX IF NOT EXISTS idx_user_device_signals_fingerprint
  ON public.user_device_signals (fingerprint_hash);

ALTER TABLE public.user_device_signals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_device_signals service role only" ON public.user_device_signals;
CREATE POLICY "user_device_signals service role only" ON public.user_device_signals
  FOR ALL USING (false) WITH CHECK (false);

-- 4. Extend the existing signup trigger to stamp trial dates + plan_code.
--    Everything else in this function (admin-email bootstrap, profile
--    upsert) is unchanged from your current version.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'richforeverglobal@gmail.com',
    '90371maledu@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com'
  );
  cfg_trial_days integer;
BEGIN
  SELECT trial_days INTO cfg_trial_days FROM public.app_settings WHERE id = 'default';
  IF cfg_trial_days IS NULL THEN
    cfg_trial_days := 3;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, status, plan_code, subscription_status, trial_started_at, trial_ends_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'approved'::public.approval_status,
    'free_trial',
    'trialing',
    now(),
    now() + (cfg_trial_days || ' days')::interval
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        status = 'approved'::public.approval_status,
        updated_at = now();
        -- trial_started_at / trial_ends_at intentionally NOT touched on
        -- conflict — an existing user's trial window is never reset.

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

==================================================
-- FILE: 20260719130000_wire_retention_to_trial.sql
==================================================
-- 019: Wire the free trial into your EXISTING retention cleanup job
-- (src/routes/api/retention.ts, already live, already using CRON_SECRET).
-- That job deletes accounts whose retention_delete_after has passed — it
-- just never had anything setting that column for trial users. This does
-- only that. Nothing else about retention.ts changes.

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'richforeverglobal@gmail.com',
    '90371maledu@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com'
  );
  cfg_trial_days integer;
BEGIN
  SELECT trial_days INTO cfg_trial_days FROM public.app_settings WHERE id = 'default';
  IF cfg_trial_days IS NULL THEN
    cfg_trial_days := 3;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, status, plan_code, subscription_status, trial_started_at, trial_ends_at, retention_delete_after)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url',
    'approved'::public.approval_status,
    'free_trial',
    'trialing',
    now(),
    now() + (cfg_trial_days || ' days')::interval,
    -- If the user never subscribes, your existing retention.ts cron will
    -- purge them ~30 days after their trial ends. This is CLEARED (set back
    -- to NULL) the moment a real subscription activates — see
    -- paystack-webhook.ts / paystack-callback.ts.
    now() + ((cfg_trial_days + 30) || ' days')::interval
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        status = 'approved'::public.approval_status,
        updated_at = now();
        -- trial_started_at / trial_ends_at / retention_delete_after
        -- intentionally NOT touched on conflict.

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
    -- Admins are never subject to trial retention cleanup.
    UPDATE public.profiles SET retention_delete_after = NULL WHERE id = NEW.id;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $function$;

==================================================
-- FILE: 20260719140000_testimonial_reactions.sql
==================================================
-- 020: One reaction (helpful/like) per user per testimonial. Additive only.

CREATE TABLE IF NOT EXISTS public.testimonial_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  testimonial_id UUID NOT NULL REFERENCES public.testimonials(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (testimonial_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_testimonial_reactions_testimonial ON public.testimonial_reactions (testimonial_id);

GRANT ALL ON public.testimonial_reactions TO service_role;

ALTER TABLE public.testimonial_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "testimonial_reactions service role only" ON public.testimonial_reactions;
CREATE POLICY "testimonial_reactions service role only" ON public.testimonial_reactions
  FOR ALL USING (false) WITH CHECK (false);
-- Reads/writes go through /api/testimonial-reactions.ts using the
-- service-role client, same pattern as every other write path here — the
-- route enforces "one reaction per logged-in user" server-side.

==================================================
-- FILE: 20260719140000_trial_plan_and_abuse_prevention.sql
==================================================
-- Store the plan a user intends to choose after their trial. Trial access is
-- still governed by app_settings and scan-limits.server.ts.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trial_selected_plan text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_trial_selected_plan_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_trial_selected_plan_check
  CHECK (trial_selected_plan IS NULL OR trial_selected_plan IN ('pro', 'elite'));

-- A trial claim binds the account email and browser fingerprint at signup.
-- It deliberately contains no name-based matching.
CREATE TABLE IF NOT EXISTS public.trial_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  fingerprint_hash text,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id),
  UNIQUE (email)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_trial_claims_fingerprint
  ON public.trial_claims (fingerprint_hash)
  WHERE fingerprint_hash IS NOT NULL;

ALTER TABLE public.trial_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "trial_claims service role only" ON public.trial_claims;
CREATE POLICY "trial_claims service role only" ON public.trial_claims
  FOR ALL USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'richforeverglobal@gmail.com',
    '90371maledu@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com'
  );
  cfg_trial_days integer;
  selected_plan text := NULLIF(NEW.raw_user_meta_data->>'trial_selected_plan', '');
  fingerprint text := NULLIF(NEW.raw_user_meta_data->>'device_fingerprint', '');
  can_start_trial boolean := true;
BEGIN
  SELECT trial_days INTO cfg_trial_days FROM public.app_settings WHERE id = 'default';
  IF cfg_trial_days IS NULL THEN cfg_trial_days := 3; END IF;
  IF selected_plan NOT IN ('pro', 'elite') THEN selected_plan := 'pro'; END IF;

  -- Email and fingerprint are the trial identity. A prior claim means this
  -- account remains usable, but it receives no fresh free-trial entitlement.
  IF EXISTS (SELECT 1 FROM public.trial_claims WHERE email = lower_email)
    OR (fingerprint IS NOT NULL AND EXISTS (SELECT 1 FROM public.trial_claims WHERE fingerprint_hash = fingerprint)) THEN
    can_start_trial := false;
  END IF;

  INSERT INTO public.profiles (id, email, full_name, avatar_url, status, plan_code, subscription_status, trial_started_at, trial_ends_at, trial_selected_plan)
  VALUES (
    NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    NEW.raw_user_meta_data->>'avatar_url', 'approved'::public.approval_status,
    CASE WHEN can_start_trial THEN 'free_trial' ELSE 'expired' END,
    CASE WHEN can_start_trial THEN 'trialing' ELSE 'none' END,
    CASE WHEN can_start_trial THEN now() ELSE NULL END,
    CASE WHEN can_start_trial THEN now() + (cfg_trial_days || ' days')::interval ELSE NULL END,
    selected_plan
  ) ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        trial_selected_plan = COALESCE(public.profiles.trial_selected_plan, EXCLUDED.trial_selected_plan),
        status = 'approved'::public.approval_status,
        updated_at = now();

  IF can_start_trial THEN
    INSERT INTO public.trial_claims (user_id, email, fingerprint_hash)
    VALUES (NEW.id, lower_email, fingerprint);
  END IF;

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;
==================================================
-- FILE: 20260719150000_payment_refund_terms_acceptance.sql
==================================================
-- Preserve the customer's explicit refund-policy acceptance with each payment attempt.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS refund_terms_accepted_at TIMESTAMPTZ NULL;
==================================================
-- FILE: 20260719151000_strategy_intake_review.sql
==================================================
CREATE TABLE IF NOT EXISTS public.strategy_intakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  extracted_text TEXT NOT NULL DEFAULT '',
  extraction_json JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_at TIMESTAMPTZ NULL,
  reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.strategy_intakes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "strategy intakes service role only" ON public.strategy_intakes;
CREATE POLICY "strategy intakes service role only" ON public.strategy_intakes
  FOR ALL USING (false) WITH CHECK (false);

GRANT ALL ON public.strategy_intakes TO service_role;
==================================================
-- FILE: 20260719153000_market_news_management.sql
==================================================
CREATE TABLE IF NOT EXISTS public.market_news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 180),
  summary TEXT NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 3000),
  kind TEXT NOT NULL CHECK (kind IN ('market_update', 'economic_event')),
  impact TEXT NOT NULL CHECK (impact IN ('low', 'medium', 'high')),
  scheduled_for TIMESTAMPTZ NULL,
  source_url TEXT NULL,
  published BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.market_news ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "market news service role only" ON public.market_news;
CREATE POLICY "market news service role only" ON public.market_news FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.market_news TO service_role;
==================================================
-- FILE: 20260719154000_browser_push_subscriptions.sql
==================================================
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fcm_token TEXT NOT NULL UNIQUE,
  enabled BOOLEAN NOT NULL DEFAULT true,
  platform TEXT NOT NULL DEFAULT 'web',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_enabled
  ON public.push_subscriptions (user_id, enabled);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push subscriptions service role only" ON public.push_subscriptions;
CREATE POLICY "push subscriptions service role only" ON public.push_subscriptions FOR ALL USING (false) WITH CHECK (false);
GRANT ALL ON public.push_subscriptions TO service_role;
==================================================
-- FILE: 20260720111500_repair_production_schema.sql
==================================================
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
  ('Weltrade', 'Open a trading account through the official RFG referral link and use the partner code when required.', 'Fast Execution', 'EA / Bot Friendly', 'RFG Partner Code', 'https://track.gowt.me/visit/?bta=45311&brand=weltrade', 'CX45311', true, 1),
  ('XM', 'Open a trading account through the official RFG referral link and copy the partner code for manual entry if requested.', 'Global Broker', 'Fast Setup', 'RFG Partner Code', 'https://affs.click/6JhJL', 'CP9J6', true, 2)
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

==================================================
-- FILE: 20260725085750_c9c4be37-de21-4fc0-bc31-ea3e2c9e463f.sql
==================================================
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS gemini_api_key text,
  ADD COLUMN IF NOT EXISTS gemini_model text;
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='app_settings' AND policyname='app_settings_admin_only') THEN
    CREATE POLICY app_settings_admin_only ON public.app_settings FOR ALL TO authenticated USING (false) WITH CHECK (false);
  END IF;
END $$;
==================================================
-- FILE: 20260728212153_32f75c59-719d-4e31-92fc-d338ca7c2ab9.sql
==================================================
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS ai_providers jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  purpose text,
  provider text,
  model text,
  success boolean NOT NULL DEFAULT false,
  failure_reason text,
  response_ms integer,
  input_tokens integer,
  output_tokens integer,
  estimated_cost numeric,
  attempt integer NOT NULL DEFAULT 1
);

GRANT ALL ON public.ai_logs TO service_role;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "ai_logs_no_client_access" ON public.ai_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS ai_logs_created_at_idx ON public.ai_logs (created_at DESC);
==================================================
-- FILE: 20260729090000_ai_admin_polish.sql
==================================================
-- EazyXPro production polish: provider persistence, public reviews, super admin guarantee.
-- Safe for existing production databases with partially-applied or older schemas.

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS ai_providers jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.app_settings
  ALTER COLUMN ai_providers SET DEFAULT '{}'::jsonb;

UPDATE public.app_settings
SET ai_providers = '{}'::jsonb
WHERE ai_providers IS NULL;

ALTER TABLE public.app_settings
  ALTER COLUMN ai_providers SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  purpose text,
  provider text,
  model text,
  success boolean NOT NULL DEFAULT false,
  failure_reason text,
  response_ms integer,
  input_tokens integer,
  output_tokens integer,
  estimated_cost numeric,
  attempt integer NOT NULL DEFAULT 1
);

ALTER TABLE public.ai_logs
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS user_id uuid,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS model text,
  ADD COLUMN IF NOT EXISTS success boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS failure_reason text,
  ADD COLUMN IF NOT EXISTS response_ms integer,
  ADD COLUMN IF NOT EXISTS input_tokens integer,
  ADD COLUMN IF NOT EXISTS output_tokens integer,
  ADD COLUMN IF NOT EXISTS estimated_cost numeric,
  ADD COLUMN IF NOT EXISTS attempt integer DEFAULT 1;

ALTER TABLE public.ai_logs
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN success SET DEFAULT false,
  ALTER COLUMN attempt SET DEFAULT 1;

UPDATE public.ai_logs
SET
  id = COALESCE(id, gen_random_uuid()),
  created_at = COALESCE(created_at, now()),
  success = COALESCE(success, false),
  attempt = COALESCE(attempt, 1)
WHERE id IS NULL
   OR created_at IS NULL
   OR success IS NULL
   OR attempt IS NULL;

ALTER TABLE public.ai_logs
  ALTER COLUMN id SET NOT NULL,
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN success SET NOT NULL,
  ALTER COLUMN attempt SET NOT NULL;

ALTER TABLE public.ai_logs
  ADD COLUMN IF NOT EXISTS status text GENERATED ALWAYS AS (
    CASE
      WHEN success THEN 'connected'
      ELSE 'failed'
    END
  ) STORED;

CREATE INDEX IF NOT EXISTS ai_logs_created_at_idx
  ON public.ai_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS ai_logs_provider_created_at_idx
  ON public.ai_logs (provider, created_at DESC);

GRANT ALL ON TABLE public.ai_logs TO service_role;

ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_logs_no_client_access" ON public.ai_logs;

CREATE POLICY "ai_logs_no_client_access"
  ON public.ai_logs
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

ALTER TABLE public.testimonials
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'approved';

ALTER TABLE public.testimonials
  ALTER COLUMN status SET DEFAULT 'approved';

UPDATE public.testimonials
SET status = 'approved'
WHERE status IS NULL
   OR status = 'pending';

DROP POLICY IF EXISTS "approved testimonials are public" ON public.testimonials;

CREATE POLICY "approved testimonials are public"
  ON public.testimonials
  FOR SELECT
  USING (status = 'approved');

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  pinned boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz NULL,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS priority text DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS pinned boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS hidden boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE public.announcements
  ALTER COLUMN id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN priority SET DEFAULT 'normal',
  ALTER COLUMN pinned SET DEFAULT false,
  ALTER COLUMN hidden SET DEFAULT false,
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();

UPDATE public.announcements
SET
  id = COALESCE(id, gen_random_uuid()),
  priority = COALESCE(priority, 'normal'),
  pinned = COALESCE(pinned, false),
  hidden = COALESCE(hidden, false),
  created_at = COALESCE(created_at, now()),
  updated_at = COALESCE(updated_at, now())
WHERE id IS NULL
   OR priority IS NULL
   OR pinned IS NULL
   OR hidden IS NULL
   OR created_at IS NULL
   OR updated_at IS NULL;

ALTER TABLE public.announcements
  ALTER COLUMN id SET NOT NULL,
  ALTER COLUMN priority SET NOT NULL,
  ALTER COLUMN pinned SET NOT NULL,
  ALTER COLUMN hidden SET NOT NULL,
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'announcements_priority_check'
      AND conrelid = 'public.announcements'::regclass
  ) THEN
    ALTER TABLE public.announcements
      ADD CONSTRAINT announcements_priority_check
      CHECK (priority IN ('low','normal','high','urgent'))
      NOT VALID;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS announcements_visible_idx
  ON public.announcements (hidden, pinned DESC, scheduled_at, expires_at);

GRANT SELECT ON TABLE public.announcements TO anon, authenticated;
GRANT ALL ON TABLE public.announcements TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "visible announcements are public" ON public.announcements;

CREATE POLICY "visible announcements are public"
  ON public.announcements
  FOR SELECT
  USING (
    hidden = false
    AND (scheduled_at IS NULL OR scheduled_at <= now())
    AND (expires_at IS NULL OR expires_at > now())
  );

CREATE OR REPLACE FUNCTION public.ensure_eazyxpro_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF lower(coalesce(NEW.email, '')) = 'eazyxpro@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    SELECT NEW.id, 'super_admin'
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = NEW.id
        AND role = 'super_admin'
    );

    INSERT INTO public.user_roles (user_id, role)
    SELECT NEW.id, 'admin'
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = NEW.id
        AND role = 'admin'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ensure_eazyxpro_super_admin_profiles ON public.profiles;

CREATE TRIGGER ensure_eazyxpro_super_admin_profiles
  AFTER INSERT OR UPDATE OF email
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_eazyxpro_super_admin();

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'super_admin'
FROM public.profiles p
WHERE lower(p.email) = 'eazyxpro@gmail.com'
  AND NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = p.id
      AND ur.role = 'super_admin'
  );

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, 'admin'
FROM public.profiles p
WHERE lower(p.email) = 'eazyxpro@gmail.com'
  AND NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = p.id
      AND ur.role = 'admin'
  );

==================================================
-- FILE: 20260729153000_announcements_admin_and_ai_routing_fix.sql
==================================================
-- Production-safe follow-up for AI routing persistence and standalone announcements.

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_by uuid;

ALTER TABLE public.app_settings
  ALTER COLUMN updated_at SET DEFAULT now();

UPDATE public.app_settings
SET updated_at = COALESCE(updated_at, now())
WHERE updated_at IS NULL;

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  pinned boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz NULL,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS body text,
  ADD COLUMN IF NOT EXISTS priority text DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS pinned boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS hidden boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

INSERT INTO public.announcements (title, body, priority, pinned, hidden, created_at, updated_at)
SELECT
  rb.name,
  rb.description,
  'normal',
  true,
  false,
  COALESCE(rb.created_at, now()),
  now()
FROM public.recommended_brokers rb
WHERE lower(rb.name) = 'announcement'
  AND NOT EXISTS (
    SELECT 1
    FROM public.announcements a
    WHERE lower(a.title) = 'announcement'
      AND a.body = rb.description
  );

UPDATE public.recommended_brokers
SET enabled = false
WHERE lower(name) = 'announcement';

==================================================
-- FILE: 20260730075439_2f700fd9-317a-428b-bdae-6436a6275059.sql
==================================================
-- 1. App settings default row (so AI routing/keys always persist)
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS free_trial_signals_enabled boolean NOT NULL DEFAULT false;

-- 2. Profiles: membership plan + signals access
DO $$ BEGIN
  CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false;

-- 3. Announcements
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
GRANT SELECT ON public.announcements TO authenticated, anon;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements
  FOR SELECT TO anon, authenticated USING (active = true);

-- 4. Signals
CREATE TABLE IF NOT EXISTS public.signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair text NOT NULL,
  order_type text NOT NULL DEFAULT 'buy',
  entry text,
  stop_loss text,
  tp1 text,
  tp2 text,
  tp3 text,
  risk_note text,
  confidence integer,
  notes text,
  chart_url text,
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
CREATE POLICY "members read signals for their plan" ON public.signals
  FOR SELECT TO authenticated USING (
    status = 'published' AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.plan::text = ANY (public.signals.audiences)
    )
  );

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
CREATE POLICY "members read updates of readable signals" ON public.signal_updates
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.signals s WHERE s.id = signal_id)
  );

CREATE INDEX IF NOT EXISTS signals_status_idx ON public.signals (status, published_at DESC);
CREATE INDEX IF NOT EXISTS signal_updates_signal_idx ON public.signal_updates (signal_id, created_at DESC);

DROP TRIGGER IF EXISTS signals_updated_at ON public.signals;
CREATE TRIGGER signals_updated_at BEFORE UPDATE ON public.signals
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
DROP TRIGGER IF EXISTS announcements_updated_at ON public.announcements;
CREATE TRIGGER announcements_updated_at BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- 5. Permanent super admins cannot be demoted or deleted
CREATE OR REPLACE FUNCTION public.protect_permanent_super_admins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_email text;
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

-- 6. Seed core strategies so the Strategy Library is not empty
INSERT INTO public.strategies (name, short_code, category, description, enabled, weight) VALUES
  ('Pulse Entry Strategy','PULSE','entry','Momentum pulse entries confirmed by higher timeframe bias and liquidity sweep.',true,3),
  ('Smart Money Concepts','SMC','structure','BOS/CHoCH market structure with premium/discount pricing.',true,3),
  ('Order Block Entry','OB','entry','Institutional order block mitigation entries.',true,2),
  ('Fair Value Gap','FVG','entry','Imbalance fills used as precision entries.',true,2),
  ('Liquidity Sweep','LIQ','liquidity','Stop-hunt sweeps of equal highs/lows before reversal.',true,3),
  ('Break of Structure','BOS','structure','Trend continuation confirmed by structure breaks.',true,2),
  ('Change of Character','CHOCH','structure','Early reversal signal at the end of a leg.',true,2),
  ('Supply and Demand','SND','zones','Fresh supply/demand zone reactions.',true,2),
  ('Support and Resistance','SR','zones','Classic horizontal level reactions.',true,1),
  ('Trendline Break','TLB','patterns','Trendline breaks with retest confirmation.',true,1),
  ('Chart Patterns','PATTERN','patterns','Head and shoulders, triangles, flags, wedges.',true,1),
  ('Candlestick Confirmation','CANDLE','confirmation','Engulfing, pin bars and rejection candles.',true,1),
  ('Fibonacci Retracement','FIB','confluence','0.618/0.705 optimal trade entry zones.',true,2),
  ('Moving Average Confluence','MA','confluence','Dynamic support/resistance and trend filter.',true,1),
  ('RSI Divergence','RSI','momentum','Regular and hidden divergence for exhaustion.',true,1),
  ('Multi Timeframe Alignment','MTF','confluence','HTF bias ladder aligned with LTF execution.',true,3),
  ('Risk and Session Filter','SESSION','risk','London/New York session timing and risk validation.',true,1)
ON CONFLICT DO NOTHING;
==================================================
-- FILE: 20260730075455_b9d963a5-3192-48ff-af61-e6a58df87424.sql
==================================================
REVOKE EXECUTE ON FUNCTION public.protect_permanent_super_admins() FROM PUBLIC, anon, authenticated;
==================================================
-- FILE: 20260730090032_f0ff2caf-3c13-422b-b79a-bbd42a3d268f.sql
==================================================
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
==================================================
-- FILE: 20260730104319_e6d6dd6c-c2b0-4959-8af0-577d9af9eb49.sql
==================================================
INSERT INTO public.strategies (name, short_code, category, description, enabled, weight)
SELECT
  'Candle Range Theory',
  'CRT',
  'liquidity',
  'Previous-candle range liquidity raid followed by confirmation toward the opposite side of the range.',
  true,
  2
WHERE NOT EXISTS (
  SELECT 1
  FROM public.strategies
  WHERE lower(name) = 'candle range theory' OR upper(coalesce(short_code, '')) = 'CRT'
);
==================================================
-- FILE: 20260730105052_fb52cb72-655f-4d7a-b50e-a8ad8ac0227d.sql
==================================================
INSERT INTO public.announcements (id, title, body, priority, pinned, active)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Welcome to EazyXPro',
  'The AI Chart Scanner and Signal engine is now live. Upload any chart, get institutional-grade analysis, and follow high-confidence signals in real time.\n\nStay tuned for weekly strategy drops and market updates.',
  'high',
  true,
  true
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  body = EXCLUDED.body,
  priority = EXCLUDED.priority,
  pinned = EXCLUDED.pinned,
  active = EXCLUDED.active,
  updated_at = now();

ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals FOR SELECT TO authenticated USING (
  (status = 'published'::text) AND (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.plan::text = ANY (signals.audiences) OR p.signals_access = true OR is_admin(auth.uid()))
    )
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;
GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own analyses" ON public.analyses;
DROP POLICY IF EXISTS "users insert own analyses" ON public.analyses;
DROP POLICY IF EXISTS "users delete own analyses" ON public.analyses;
CREATE POLICY "users read own analyses" ON public.analyses FOR SELECT TO authenticated USING ((user_id = auth.uid()) OR is_admin(auth.uid()));
CREATE POLICY "users insert own analyses" ON public.analyses FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "users delete own analyses" ON public.analyses FOR DELETE TO authenticated USING ((user_id = auth.uid()) OR is_admin(auth.uid()));

ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "approved users read strategies" ON public.strategies;
DROP POLICY IF EXISTS "signed in users read enabled strategies" ON public.strategies;
CREATE POLICY "approved users read strategies" ON public.strategies FOR SELECT TO authenticated USING (is_approved(auth.uid()) AND enabled = true);
CREATE POLICY "signed in users read enabled strategies" ON public.strategies FOR SELECT TO authenticated USING (enabled = true);

GRANT SELECT ON public.strategies TO authenticated;
GRANT ALL ON public.strategies TO service_role;

GRANT SELECT ON public.strategy_documents TO authenticated;
GRANT ALL ON public.strategy_documents TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements FOR SELECT TO anon, authenticated USING (active = true);

GRANT SELECT ON public.announcements TO anon;
GRANT SELECT ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings_admin_only" ON public.app_settings;
CREATE POLICY "app_settings_admin_only" ON public.app_settings FOR ALL TO authenticated USING (is_admin(auth.uid())) WITH CHECK (is_admin(auth.uid()));

GRANT ALL ON public.app_settings TO service_role;

INSERT INTO public.app_settings (id, ai_providers, free_trial_signals_enabled)
VALUES ('default', '{}'::jsonb, false)
ON CONFLICT (id) DO NOTHING;

SELECT COUNT(*) AS strategy_count FROM public.strategies;
SELECT COUNT(*) AS signal_count FROM public.signals;
SELECT COUNT(*) AS announcement_count FROM public.announcements;
==================================================
-- FILE: 20260730110721_d5c69f55-1c87-47d0-8627-320e14ccb88b.sql
==================================================
-- Final patch: make strategy names unique so the seeding and app are stable.
ALTER TABLE public.strategies ADD CONSTRAINT strategies_name_unique UNIQUE (name);

-- Re-run seed now that the unique constraint exists (updates descriptions/weights).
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

-- Ensure the auto-admin trigger uses the latest admin email list.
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

==================================================
-- FILE: 20260730111637_e4be34f9-7900-49da-8063-bd1e3f867acc.sql
==================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

GRANT SELECT ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;

GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;

NOTIFY pgrst, 'reload schema';
==================================================
-- FILE: 20260730112705_86ff3fba-a192-4902-93fa-85c9c31f36f0.sql
==================================================
-- Only the owner account is permanently protected from role changes/removal.
CREATE OR REPLACE FUNCTION public.protect_permanent_super_admins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_email text;
BEGIN
  SELECT lower(email) INTO target_email FROM public.profiles WHERE id = OLD.user_id;
  IF target_email = 'eazyxpro@gmail.com' THEN
    RAISE EXCEPTION 'The owner account cannot be changed';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS protect_permanent_super_admins ON public.user_roles;
CREATE TRIGGER protect_permanent_super_admins
BEFORE DELETE OR UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.protect_permanent_super_admins();

-- Ensure the owner is approved and fully privileged.
UPDATE public.profiles SET status = 'approved'
WHERE lower(email) = 'eazyxpro@gmail.com';

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, r.role
FROM public.profiles p
CROSS JOIN (VALUES ('super_admin'::app_role), ('admin'::app_role)) AS r(role)
WHERE lower(p.email) = 'eazyxpro@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

NOTIFY pgrst, 'reload schema';
==================================================
-- FILE: 20260801000000_schema_and_strategies_repair.sql
==================================================
-- 1. Ensure Enums exist
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'member_plan') THEN
    CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_status') THEN
    CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
  END IF;
END $$;

-- 2. Repair Profiles table (Safe Additive)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS plan_code text NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS has_unlimited_scans boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scans_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retention_delete_after timestamptz,
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS trial_selected_plan text,
  ADD COLUMN IF NOT EXISTS status public.approval_status NOT NULL DEFAULT 'pending';

-- 3. Fix Signals RLS (The source of the reported error)
-- We drop and recreate to ensure it uses the newly added column and supports both plan types
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals
  FOR SELECT TO authenticated USING (
    status = 'published' AND (
      public.is_admin(auth.uid()) OR
      EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND (
          p.plan::text = ANY (public.signals.audiences) OR
          p.plan_code = ANY (public.signals.audiences)
        )
      )
    )
  );

-- 4. Restore/Seed Strategy Library
ALTER TABLE public.strategies
  ADD COLUMN IF NOT EXISTS short_code text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS weight integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Ensure unique constraint for short_code to support ON CONFLICT
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'strategies_short_code_key') THEN
    ALTER TABLE public.strategies ADD CONSTRAINT strategies_short_code_key UNIQUE (short_code);
  END IF;
END $$;

INSERT INTO public.strategies (name, short_code, category, description, enabled, weight)
VALUES
  ('Pulse Entry Strategy','PULSE','entry','Momentum pulse entries confirmed by higher timeframe bias and liquidity sweep.',true,3),
  ('Smart Money Concepts','SMC','structure','BOS/CHoCH market structure with premium/discount pricing.',true,3),
  ('Order Block Entry','OB','entry','Institutional order block mitigation entries.',true,2),
  ('Fair Value Gap','FVG','entry','Imbalance fills used as precision entries.',true,2),
  ('Liquidity Sweep','LIQ','liquidity','Stop-hunt sweeps of equal highs/lows before reversal.',true,3),
  ('Break of Structure','BOS','structure','Trend continuation confirmed by structure breaks.',true,2),
  ('Change of Character','CHOCH','structure','Early reversal signal at the end of a leg.',true,2),
  ('Supply and Demand','SND','zones','Fresh supply/demand zone reactions.',true,2),
  ('Support and Resistance','SR','zones','Classic horizontal level reactions.',true,1),
  ('Trendline Break','TLB','patterns','Trendline breaks with retest confirmation.',true,1),
  ('Chart Patterns','PATTERN','patterns','Head and shoulders, triangles, flags, wedges.',true,1),
  ('Candlestick Confirmation','CANDLE','confirmation','Engulfing, pin bars and rejection candles.',true,1),
  ('Fibonacci Retracement','FIB','confluence','0.618/0.705 optimal trade entry zones.',true,2),
  ('Moving Average Confluence','MA','confluence','Dynamic support/resistance and trend filter.',true,1),
  ('RSI Divergence','RSI','momentum','Regular and hidden divergence for exhaustion.',true,1),
  ('Multi Timeframe Alignment','MTF','confluence','HTF bias ladder aligned with LTF execution.',true,3),
  ('Risk and Session Filter','SESSION','risk','London/New York session timing and risk validation.',true,1)
ON CONFLICT (short_code) DO UPDATE SET
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  weight = EXCLUDED.weight,
  enabled = EXCLUDED.enabled,
  updated_at = now();

-- 5. Ensure App Settings default row exists
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;
