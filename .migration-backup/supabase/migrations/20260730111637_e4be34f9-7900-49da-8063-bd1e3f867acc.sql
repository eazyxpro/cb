GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;

GRANT SELECT ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;

GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;

NOTIFY pgrst, 'reload schema';