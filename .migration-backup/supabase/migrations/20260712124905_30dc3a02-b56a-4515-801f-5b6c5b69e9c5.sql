
DROP POLICY IF EXISTS "public write strategies v1" ON public.strategies;
DROP POLICY IF EXISTS "public write docs v1" ON public.strategy_documents;
DROP POLICY IF EXISTS "public write analyses v1" ON public.analyses;

REVOKE INSERT, UPDATE, DELETE ON public.strategies FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.strategy_documents FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.analyses FROM anon, authenticated;
