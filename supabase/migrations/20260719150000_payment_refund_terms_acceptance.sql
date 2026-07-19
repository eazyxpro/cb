-- Preserve the customer's explicit refund-policy acceptance with each payment attempt.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS refund_terms_accepted_at TIMESTAMPTZ NULL;