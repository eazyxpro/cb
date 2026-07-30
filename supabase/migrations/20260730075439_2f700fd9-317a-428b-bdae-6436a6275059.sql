-- 1. App settings default row (so AI routing/keys always persist)
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS free_trial_signals_enabled boolean NOT NULL DEFAULT false;

-- 2. Profiles: membership plan + signals access
DO $$ BEGIN
  CREATE TYPE public.member_plan AS ENUM ('free_trial','scanner','signals','pro','elite');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan public.member_plan NOT NULL DEFAULT 'free_trial',
  ADD COLUMN IF NOT EXISTS signals_access boolean NOT NULL DEFAULT false;

-- 3. Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  description text,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.announcements TO authenticated, anon;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements
  FOR SELECT TO anon, authenticated USING (active = true);

-- 4. Signals
CREATE TABLE IF NOT EXISTS public.signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair text NOT NULL,
  order_type text NOT NULL DEFAULT 'buy',
  entry text,
  stop_loss text,
  tp1 text,
  tp2 text,
  tp3 text,
  risk_note text,
  confidence integer,
  notes text,
  chart_url text,
  analysis_json jsonb,
  status text NOT NULL DEFAULT 'draft',
  audiences text[] NOT NULL DEFAULT '{}',
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;
ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals
  FOR SELECT TO authenticated USING (
    status = 'published' AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.plan::text = ANY (public.signals.audiences)
    )
  );

CREATE TABLE IF NOT EXISTS public.signal_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_id uuid NOT NULL REFERENCES public.signals(id) ON DELETE CASCADE,
  kind text NOT NULL,
  message text,
  analysis_json jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;
ALTER TABLE public.signal_updates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read updates of readable signals" ON public.signal_updates;
CREATE POLICY "members read updates of readable signals" ON public.signal_updates
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.signals s WHERE s.id = signal_id)
  );

CREATE INDEX IF NOT EXISTS signals_status_idx ON public.signals (status, published_at DESC);
CREATE INDEX IF NOT EXISTS signal_updates_signal_idx ON public.signal_updates (signal_id, created_at DESC);

DROP TRIGGER IF EXISTS signals_updated_at ON public.signals;
CREATE TRIGGER signals_updated_at BEFORE UPDATE ON public.signals
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();
DROP TRIGGER IF EXISTS announcements_updated_at ON public.announcements;
CREATE TRIGGER announcements_updated_at BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- 5. Permanent super admins cannot be demoted or deleted
CREATE OR REPLACE FUNCTION public.protect_permanent_super_admins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_email text;
BEGIN
  SELECT lower(email) INTO target_email FROM public.profiles WHERE id = OLD.user_id;
  IF target_email IN ('eazyxpro@gmail.com','karabojosephmaledu@gmail.com') THEN
    RAISE EXCEPTION 'Permanent super admin roles cannot be changed';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS protect_super_admins ON public.user_roles;
CREATE TRIGGER protect_super_admins BEFORE DELETE OR UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.protect_permanent_super_admins();

-- 6. Seed core strategies so the Strategy Library is not empty
INSERT INTO public.strategies (name, short_code, category, description, enabled, weight) VALUES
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
ON CONFLICT DO NOTHING;