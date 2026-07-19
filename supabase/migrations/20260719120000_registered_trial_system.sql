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
