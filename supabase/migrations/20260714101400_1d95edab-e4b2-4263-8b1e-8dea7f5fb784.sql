
-- Storage policies for private strategy-docs bucket: admin-only
DROP POLICY IF EXISTS "admins read strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins insert strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins update strategy-docs" ON storage.objects;
DROP POLICY IF EXISTS "admins delete strategy-docs" ON storage.objects;

CREATE POLICY "admins read strategy-docs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins insert strategy-docs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins update strategy-docs"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()))
WITH CHECK (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));

CREATE POLICY "admins delete strategy-docs"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'strategy-docs' AND public.is_admin(auth.uid()));
