ALTER TABLE public.analyses
  ADD COLUMN IF NOT EXISTS request_hash text,
  ADD COLUMN IF NOT EXISTS image_fingerprints text[],
  ADD COLUMN IF NOT EXISTS parent_analysis_id uuid REFERENCES public.analyses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS analysis_kind text NOT NULL DEFAULT 'initial';

ALTER TABLE public.analyses
  DROP CONSTRAINT IF EXISTS analyses_analysis_kind_check;

ALTER TABLE public.analyses
  ADD CONSTRAINT analyses_analysis_kind_check CHECK (analysis_kind IN ('initial', 're_entry'));

CREATE INDEX IF NOT EXISTS analyses_user_request_hash_idx
  ON public.analyses(user_id, request_hash, created_at DESC)
  WHERE request_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS analyses_parent_analysis_id_idx
  ON public.analyses(parent_analysis_id, created_at DESC)
  WHERE parent_analysis_id IS NOT NULL;