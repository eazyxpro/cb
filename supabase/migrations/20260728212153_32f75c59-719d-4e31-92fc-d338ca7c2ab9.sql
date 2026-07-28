ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS ai_providers jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.ai_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  purpose text,
  provider text,
  model text,
  success boolean NOT NULL DEFAULT false,
  failure_reason text,
  response_ms integer,
  input_tokens integer,
  output_tokens integer,
  estimated_cost numeric,
  attempt integer NOT NULL DEFAULT 1
);

GRANT ALL ON public.ai_logs TO service_role;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "ai_logs_no_client_access" ON public.ai_logs FOR ALL TO authenticated USING (false) WITH CHECK (false);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS ai_logs_created_at_idx ON public.ai_logs (created_at DESC);