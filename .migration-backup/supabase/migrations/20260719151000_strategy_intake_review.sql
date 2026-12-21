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