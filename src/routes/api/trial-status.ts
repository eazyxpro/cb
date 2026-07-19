import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/trial-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: roles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
        const isAdmin = ((roles ?? []) as Array<{ role: string }>).some((r) => r.role === "admin" || r.role === "super_admin");

        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("plan_code, subscription_status, has_unlimited_scans, trial_started_at, trial_ends_at")
          .eq("id", userId)
          .maybeSingle();

        const { data: settings } = await supabaseAdmin
          .from("app_settings")
          .select("trial_enabled, trial_days, trial_scan_limit_daily, trial_scan_limit_total")
          .eq("id", "default")
          .maybeSingle();

        const startOfTodayUtc = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())).toISOString();
        const { count: usedToday } = await supabaseAdmin
          .from("analyses")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", startOfTodayUtc);

        const trialStartedAt = profile?.trial_started_at ? new Date(profile.trial_started_at as string) : null;
        const trialEndsAt = profile?.trial_ends_at ? new Date(profile.trial_ends_at as string) : null;
        const trialDays = settings?.trial_days ?? 3;
        const trialDay = trialStartedAt
          ? Math.min(trialDays, Math.floor((Date.now() - trialStartedAt.getTime()) / (24 * 60 * 60 * 1000)) + 1)
          : 1;

        return Response.json({
          isAdmin,
          planCode: profile?.plan_code ?? "free_trial",
          subscriptionStatus: profile?.subscription_status ?? "none",
          hasUnlimitedScans: !!profile?.has_unlimited_scans,
          trialEnabled: settings?.trial_enabled ?? true,
          trialDay,
          trialDays,
          trialEndsAt: profile?.trial_ends_at ?? null,
          trialExpired: !isAdmin && !!trialEndsAt && Date.now() > trialEndsAt.getTime() && (profile?.plan_code ?? "free_trial") === "free_trial",
          dailyLimit: settings?.trial_scan_limit_daily ?? 5,
          usedToday: usedToday ?? 0,
        });
      },
    },
  },
});
