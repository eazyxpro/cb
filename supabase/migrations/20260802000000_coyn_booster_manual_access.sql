ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS manual_access_until TIMESTAMPTZ NULL;

ALTER TABLE public.app_settings
  ALTER COLUMN trial_enabled SET DEFAULT false;

UPDATE public.app_settings
SET trial_enabled = false,
    updated_at = now()
WHERE id = 'default';
