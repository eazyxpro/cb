-- 1. Ensure Types exist
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'member_plan') THEN
    CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_status') THEN
    CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
  END IF;
END $$;

-- 2. Repair Profiles table (Safe Additive)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS plan_code text NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS has_unlimited_scans boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scans_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retention_delete_after timestamptz,
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS trial_selected_plan text;

-- Ensure status uses the enum if possible, or stays as is if it's already a column
-- If it's a text column and we want it to be approval_status, we have to be careful.
-- Usually it's better to just leave it if it exists or add it if not.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS status public.approval_status NOT NULL DEFAULT 'pending';

-- 3. Fix Signals RLS (The source of the reported error)
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals
  FOR SELECT TO authenticated USING (
    status = 'published' AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND (
        p.plan::text = ANY (public.signals.audiences) OR
        p.plan_code = ANY (public.signals.audiences)
      )
    )
  );

-- 4. Restore/Seed Strategy Library
-- First ensure the table has the right structure
ALTER TABLE public.strategies
  ADD COLUMN IF NOT EXISTS short_code text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS weight integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;

-- Ensure unique index exists for ON CONFLICT
CREATE UNIQUE INDEX IF NOT EXISTS strategies_short_code_unique ON public.strategies (lower(short_code)) WHERE short_code IS NOT NULL;

INSERT INTO public.strategies (name, short_code, category, description, enabled, weight)
VALUES
  ('Pulse Entry Strategy','PULSE','entry','Momentum pulse entries confirmed by higher timeframe bias and liquidity sweep.',true,3),
  ('Smart Money Concepts','SMC','structure','BOS/CHoCH market structure with premium/discount pricing.',true,3),
  ('Order Block Entry','OB','entry','Institutional order block mitigation entries.',true,2),
  ('Fair Value Gap','FVG','entry','Imbalance fills used as precision entries.',true,2),
  ('Liquidity Sweep','LIQ','liquidity','Stop-hunt sweeps of equal highs/lows before reversal.',true,3),
  ('Break of Structure','BOS','structure','Trend continuation confirmed by structure breaks.',true,2),
  ('Change of Character','CHOCH','structure','Early reversal signal at the end of a leg.',true,2),
  ('Supply and Demand','SND','zones','Fresh supply/demand zone reactions.',true,2),
  ('Support and Resistance','SR','zones','Classic horizontal level reactions.',true,1),
  ('Trendline Break','TLB','patterns','Trendline breaks with retest confirmation.',true,1),
  ('Chart Patterns','PATTERN','patterns','Head and shoulders, triangles, flags, wedges.',true,1),
  ('Candlestick Confirmation','CANDLE','confirmation','Engulfing, pin bars and rejection candles.',true,1),
  ('Fibonacci Retracement','FIB','confluence','0.618/0.705 optimal trade entry zones.',true,2),
  ('Moving Average Confluence','MA','confluence','Dynamic support/resistance and trend filter.',true,1),
  ('RSI Divergence','RSI','momentum','Regular and hidden divergence for exhaustion.',true,1),
  ('Multi Timeframe Alignment','MTF','confluence','HTF bias ladder aligned with LTF execution.',true,3),
  ('Risk and Session Filter','SESSION','risk','London/New York session timing and risk validation.',true,1)
ON CONFLICT (short_code) DO UPDATE SET
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  weight = EXCLUDED.weight,
  enabled = EXCLUDED.enabled;

-- 5. Ensure App Settings default row exists
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

-- 6. Verify and grant permissions
GRANT SELECT ON public.strategies TO authenticated;
GRANT SELECT ON public.signals TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
