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