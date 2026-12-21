-- Only the owner account is permanently protected from role changes/removal.
CREATE OR REPLACE FUNCTION public.protect_permanent_super_admins()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_email text;
BEGIN
  SELECT lower(email) INTO target_email FROM public.profiles WHERE id = OLD.user_id;
  IF target_email = 'eazyxpro@gmail.com' THEN
    RAISE EXCEPTION 'The owner account cannot be changed';
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS protect_permanent_super_admins ON public.user_roles;
CREATE TRIGGER protect_permanent_super_admins
BEFORE DELETE OR UPDATE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.protect_permanent_super_admins();

-- Ensure the owner is approved and fully privileged.
UPDATE public.profiles SET status = 'approved'
WHERE lower(email) = 'eazyxpro@gmail.com';

INSERT INTO public.user_roles (user_id, role)
SELECT p.id, r.role
FROM public.profiles p
CROSS JOIN (VALUES ('super_admin'::app_role), ('admin'::app_role)) AS r(role)
WHERE lower(p.email) = 'eazyxpro@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;

NOTIFY pgrst, 'reload schema';