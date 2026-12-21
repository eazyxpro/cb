DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "admins manage profiles" ON public.profiles;
DROP POLICY IF EXISTS "read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "super_admin manages roles" ON public.user_roles;
DROP POLICY IF EXISTS "approved users read enabled strategies" ON public.strategies;
DROP POLICY IF EXISTS "admins manage strategies" ON public.strategies;
DROP POLICY IF EXISTS "admins manage strategy docs" ON public.strategy_documents;
DROP POLICY IF EXISTS "own analyses read" ON public.analyses;
DROP POLICY IF EXISTS "own analyses insert" ON public.analyses;
DROP POLICY IF EXISTS "admins update analyses" ON public.analyses;

CREATE POLICY "own profile read" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

CREATE POLICY "read own roles" ON public.user_roles
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "signed in users read enabled strategies" ON public.strategies
FOR SELECT TO authenticated
USING (enabled = true);

CREATE POLICY "own analyses read" ON public.analyses
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "own analyses insert" ON public.analyses
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_approved(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.is_approved(uuid) TO service_role;