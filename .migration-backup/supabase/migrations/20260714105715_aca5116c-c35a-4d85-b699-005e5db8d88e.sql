
ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS outcome TEXT CHECK (outcome IN ('win','loss','open','breakeven')),
  ADD COLUMN IF NOT EXISTS pnl_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS pnl_currency TEXT CHECK (pnl_currency IN ('USD','ZAR','EUR','GBP','NGN')),
  ADD COLUMN IF NOT EXISTS journal_notes TEXT;
