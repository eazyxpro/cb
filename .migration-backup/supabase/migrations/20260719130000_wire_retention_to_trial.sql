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
