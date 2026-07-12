
CREATE TABLE public.strategies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  description TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategies TO anon, authenticated;
GRANT ALL ON public.strategies TO service_role;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read strategies" ON public.strategies FOR SELECT USING (true);
CREATE POLICY "public write strategies v1" ON public.strategies FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.strategy_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  strategy_id UUID NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  storage_path TEXT,
  mime TEXT,
  extracted_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.strategy_documents TO anon, authenticated;
GRANT ALL ON public.strategy_documents TO service_role;
ALTER TABLE public.strategy_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read docs" ON public.strategy_documents FOR SELECT USING (true);
CREATE POLICY "public write docs v1" ON public.strategy_documents FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.analyses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  pair TEXT,
  image_count INT NOT NULL DEFAULT 0,
  result_json JSONB NOT NULL,
  verdict TEXT NOT NULL,
  confidence TEXT,
  confidence_score INT,
  matched_strategy_id UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analyses TO anon, authenticated;
GRANT ALL ON public.analyses TO service_role;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read analyses" ON public.analyses FOR SELECT USING (true);
CREATE POLICY "public write analyses v1" ON public.analyses FOR ALL USING (true) WITH CHECK (true);
