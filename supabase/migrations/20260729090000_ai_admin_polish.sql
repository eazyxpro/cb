-- EazyXPro production polish: provider persistence, public reviews, super admin guarantee.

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
ALTER TABLE public.ai_logs ADD COLUMN IF NOT EXISTS status text GENERATED ALWAYS AS (CASE WHEN success THEN 'connected' ELSE 'failed' END) STORED;
CREATE INDEX IF NOT EXISTS ai_logs_created_at_idx ON public.ai_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS ai_logs_provider_created_at_idx ON public.ai_logs (provider, created_at DESC);
GRANT ALL ON public.ai_logs TO service_role;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ai_logs_no_client_access" ON public.ai_logs;
CREATE POLICY "ai_logs_no_client_access" ON public.ai_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);

ALTER TABLE public.testimonials ALTER COLUMN status SET DEFAULT 'approved';
UPDATE public.testimonials SET status = 'approved' WHERE status = 'pending';
DROP POLICY IF EXISTS "approved testimonials are public" ON public.testimonials;
CREATE POLICY "approved testimonials are public" ON public.testimonials
  FOR SELECT USING (status = 'approved');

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
CREATE INDEX IF NOT EXISTS announcements_visible_idx ON public.announcements (hidden, pinned DESC, scheduled_at, expires_at);
GRANT SELECT ON public.announcements TO anon, authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "visible announcements are public" ON public.announcements;
CREATE POLICY "visible announcements are public" ON public.announcements
  FOR SELECT USING (hidden = false AND (scheduled_at IS NULL OR scheduled_at <= now()) AND (expires_at IS NULL OR expires_at > now()));

CREATE OR REPLACE FUNCTION public.ensure_eazyxpro_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(coalesce(NEW.email, '')) = 'eazyxpro@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ensure_eazyxpro_super_admin_profiles ON public.profiles;
CREATE TRIGGER ensure_eazyxpro_super_admin_profiles
AFTER INSERT OR UPDATE OF email ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.ensure_eazyxpro_super_admin();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin' FROM public.profiles WHERE lower(email) = 'eazyxpro@gmail.com'
ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM public.profiles WHERE lower(email) = 'eazyxpro@gmail.com'
ON CONFLICT DO NOTHING;
