-- Fresh start: wipe all existing analyses (trading journal + scan history)
TRUNCATE TABLE public.analyses;

-- Reviews table for the public landing page
CREATE TABLE public.reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  avatar_url TEXT,
  country_code TEXT,
  comment TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT ON public.reviews TO anon;
GRANT SELECT ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Anyone (logged in or not) can read reviews
CREATE POLICY "anyone can read reviews"
  ON public.reviews FOR SELECT
  TO anon, authenticated
  USING (true);

-- Only the server (service_role via edge/serverfn) writes reviews.
-- No direct client insert policy: the /api/reviews endpoint validates and inserts.
