-- 020: One reaction (helpful/like) per user per testimonial. Additive only.

CREATE TABLE IF NOT EXISTS public.testimonial_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  testimonial_id UUID NOT NULL REFERENCES public.testimonials(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (testimonial_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_testimonial_reactions_testimonial ON public.testimonial_reactions (testimonial_id);

GRANT ALL ON public.testimonial_reactions TO service_role;

ALTER TABLE public.testimonial_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "testimonial_reactions service role only" ON public.testimonial_reactions;
CREATE POLICY "testimonial_reactions service role only" ON public.testimonial_reactions
  FOR ALL USING (false) WITH CHECK (false);
-- Reads/writes go through /api/testimonial-reactions.ts using the
-- service-role client, same pattern as every other write path here — the
-- route enforces "one reaction per logged-in user" server-side.
