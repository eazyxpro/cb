CREATE POLICY "no direct client access to strategy docs" ON public.strategy_documents
FOR ALL TO authenticated
USING (false)
WITH CHECK (false);