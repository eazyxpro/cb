INSERT INTO public.strategies (name, short_code, category, description, enabled, weight)
SELECT
  'Candle Range Theory',
  'CRT',
  'liquidity',
  'Previous-candle range liquidity raid followed by confirmation toward the opposite side of the range.',
  true,
  2
WHERE NOT EXISTS (
  SELECT 1
  FROM public.strategies
  WHERE lower(name) = 'candle range theory' OR upper(coalesce(short_code, '')) = 'CRT'
);