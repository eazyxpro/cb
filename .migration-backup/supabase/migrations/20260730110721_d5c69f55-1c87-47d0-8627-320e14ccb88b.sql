-- Final patch: make strategy names unique so the seeding and app are stable.
ALTER TABLE public.strategies ADD CONSTRAINT strategies_name_unique UNIQUE (name);

-- Re-run seed now that the unique constraint exists (updates descriptions/weights).
INSERT INTO public.strategies (name, short_code, category, description, weight, enabled) VALUES
  ('Pulse Entry Strategy', 'PULSE', 'confluence', 'Disciplined return-to-zone entry framework. Waits for a confirmed push away from a Pulse Zone, a pullback back into it, and confirmation before triggering. Works as an additional confluence layer alongside all other enabled strategies.', 1, true),
  ('Smart Money Concepts', 'SMC', 'structure', 'BOS/CHoCH market structure with premium/discount pricing.', 3, true),
  ('Order Block Entry', 'OB', 'entry', 'Institutional order block mitigation entries.', 2, true),
  ('Fair Value Gap', 'FVG', 'entry', 'Imbalance fills used as precision entries.', 2, true),
  ('Liquidity Sweep', 'LIQ', 'liquidity', 'Stop-hunt sweeps of equal highs/lows before reversal.', 3, true),
  ('Break of Structure', 'BOS', 'structure', 'Trend continuation confirmed by structure breaks.', 2, true),
  ('Change of Character', 'CHOCH', 'structure', 'Early reversal signal at the end of a leg.', 2, true),
  ('Supply and Demand', 'SND', 'zones', 'Fresh supply/demand zone reactions.', 2, true),
  ('Support and Resistance', 'SR', 'zones', 'Classic horizontal level reactions.', 1, true),
  ('Trendline Break', 'TLB', 'patterns', 'Trendline breaks with retest confirmation.', 1, true),
  ('Chart Patterns', 'PATTERN', 'patterns', 'Head and shoulders, triangles, flags, wedges.', 1, true),
  ('Candlestick Confirmation', 'CANDLE', 'confirmation', 'Engulfing, pin bars and rejection candles.', 1, true),
  ('Fibonacci Retracement', 'FIB', 'confluence', '0.618/0.705 optimal trade entry zones.', 2, true),
  ('Moving Average Confluence', 'MA', 'confluence', 'Dynamic support/resistance and trend filter.', 1, true),
  ('RSI Divergence', 'RSI', 'momentum', 'Regular and hidden divergence for exhaustion.', 1, true),
  ('Multi Timeframe Alignment', 'MTF', 'confluence', 'HTF bias ladder aligned with LTF execution.', 3, true),
  ('Risk and Session Filter', 'SESSION', 'risk', 'London/New York session timing and risk validation.', 1, true),
  ('Candle Range Theory', 'CRT', 'liquidity', 'Previous-candle range liquidity raid followed by confirmation toward the opposite side of the range.', 2, true)
ON CONFLICT (name) DO UPDATE SET
  short_code = EXCLUDED.short_code,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  weight = EXCLUDED.weight,
  enabled = EXCLUDED.enabled;

-- Ensure the auto-admin trigger uses the latest admin email list.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  lower_email text := lower(NEW.email);
  is_admin_email boolean := lower_email IN (
    'eazyxpro@gmail.com',
    'richforeverglobal@gmail.com',
    'karabojosephmaledu@gmail.com',
    'k4yddu@gmail.com',
    '90371maledu@gmail.com'
  );
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, status)
  VALUES (NEW.id, NEW.email,
          COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
          NEW.raw_user_meta_data->>'avatar_url', 'approved')
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    status = 'approved',
    updated_at = now();

  IF is_admin_email THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'super_admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'admin') ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id,'user') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
