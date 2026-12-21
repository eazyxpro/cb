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
