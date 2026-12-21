
ALTER TABLE public.strategies
  ADD COLUMN IF NOT EXISTS short_code text,
  ADD COLUMN IF NOT EXISTS weight integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS strategies_short_code_unique
  ON public.strategies (lower(short_code))
  WHERE short_code IS NOT NULL;

DROP TRIGGER IF EXISTS strategies_set_updated_at ON public.strategies;
CREATE TRIGGER strategies_set_updated_at
  BEFORE UPDATE ON public.strategies
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS mode text,
  ADD COLUMN IF NOT EXISTS per_strategy_scores jsonb;
