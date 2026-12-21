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