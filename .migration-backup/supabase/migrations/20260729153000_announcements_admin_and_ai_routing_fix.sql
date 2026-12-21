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
