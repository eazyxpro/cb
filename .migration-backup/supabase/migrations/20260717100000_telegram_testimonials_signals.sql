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
