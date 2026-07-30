INSERT INTO public.announcements (id, title, body, priority, pinned, active)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Welcome to EazyXPro',
  'The AI Chart Scanner and Signal engine is now live. Upload any chart, get institutional-grade analysis, and follow high-confidence signals in real time.\n\nStay tuned for weekly strategy drops and market updates.',
  'high',
  true,
  true
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  body = EXCLUDED.body,
  priority = EXCLUDED.priority,
  pinned = EXCLUDED.pinned,
  active = EXCLUDED.active,
  updated_at = now();

ALTER TABLE public.signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read signals for their plan" ON public.signals;
CREATE POLICY "members read signals for their plan" ON public.signals FOR SELECT TO authenticated USING (
  (status = 'published'::text) AND (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.plan::text = ANY (signals.audiences) OR p.signals_access = true OR is_admin(auth.uid()))
    )
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.signals TO authenticated;
GRANT ALL ON public.signals TO service_role;
GRANT SELECT ON public.signal_updates TO authenticated;
GRANT ALL ON public.signal_updates TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users read own analyses" ON public.analyses;
DROP POLICY IF EXISTS "users insert own analyses" ON public.analyses;
DROP POLICY IF EXISTS "users delete own analyses" ON public.analyses;
CREATE POLICY "users read own analyses" ON public.analyses FOR SELECT TO authenticated USING ((user_id = auth.uid()) OR is_admin(auth.uid()));
CREATE POLICY "users insert own analyses" ON public.analyses FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "users delete own analyses" ON public.analyses FOR DELETE TO authenticated USING ((user_id = auth.uid()) OR is_admin(auth.uid()));

ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "approved users read strategies" ON public.strategies;
DROP POLICY IF EXISTS "signed in users read enabled strategies" ON public.strategies;
CREATE POLICY "approved users read strategies" ON public.strategies FOR SELECT TO authenticated USING (is_approved(auth.uid()) AND enabled = true);
CREATE POLICY "signed in users read enabled strategies" ON public.strategies FOR SELECT TO authenticated USING (enabled = true);

GRANT SELECT ON public.strategies TO authenticated;
GRANT ALL ON public.strategies TO service_role;

GRANT SELECT ON public.strategy_documents TO authenticated;
GRANT ALL ON public.strategy_documents TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone reads active announcements" ON public.announcements;
CREATE POLICY "anyone reads active announcements" ON public.announcements FOR SELECT TO anon, authenticated USING (active = true);

GRANT SELECT ON public.announcements TO anon;
GRANT SELECT ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_settings_admin_only" ON public.app_settings;
CREATE POLICY "app_settings_admin_only" ON public.app_settings FOR ALL TO authenticated USING (is_admin(auth.uid())) WITH CHECK (is_admin(auth.uid()));

GRANT ALL ON public.app_settings TO service_role;

INSERT INTO public.app_settings (id, ai_providers, free_trial_signals_enabled)
VALUES ('default', '{}'::jsonb, false)
ON CONFLICT (id) DO NOTHING;

SELECT COUNT(*) AS strategy_count FROM public.strategies;
SELECT COUNT(*) AS signal_count FROM public.signals;
SELECT COUNT(*) AS announcement_count FROM public.announcements;