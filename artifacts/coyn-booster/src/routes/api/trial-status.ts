import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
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
          return toErrorResponse(e, "trial-status");
        }

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        if (new URL(request.url).searchParams.get("notifications") === "1") {
          const { data, error } = await supabaseAdmin
            .from("push_subscriptions")
            .select("enabled, updated_at")
            .eq("user_id", userId)
            .eq("enabled", true)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ enabled: !!data?.enabled, updatedAt: data?.updated_at ?? null });
        }

        const { data: roles } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);
        const isAdmin = ((roles ?? []) as Array<{ role: string }>).some(
          (r) => r.role === "admin" || r.role === "super_admin",
        );

        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select(
            "plan_code, subscription_status, has_unlimited_scans, trial_started_at, trial_ends_at, manual_access_until",
          )
          .eq("id", userId)
          .maybeSingle();

        const { data: settings } = await supabaseAdmin
          .from("app_settings")
          .select(
            "trial_enabled, trial_days, trial_scan_limit_daily, trial_scan_limit_total, trial_picture_limit_daily, reentry_access_trial, reentry_access_pro, reentry_access_elite, reentry_access_admin, mentor_note_access_trial, mentor_note_access_pro, mentor_note_access_elite, mentor_note_access_admin",
          )
          .eq("id", "default")
          .maybeSingle();

        const startOfTodayUtc = new Date(
          Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()),
        ).toISOString();
        const { count: usedToday } = await supabaseAdmin
          .from("analyses")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", startOfTodayUtc);

        const trialStartedAt = profile?.trial_started_at
          ? new Date(profile.trial_started_at as string)
          : null;
        const trialEndsAt = profile?.trial_ends_at
          ? new Date(profile.trial_ends_at as string)
          : null;
        const manualAccessUntil = profile?.manual_access_until
          ? new Date(profile.manual_access_until as string)
          : null;
        const manualAccessActive =
          manualAccessUntil !== null && manualAccessUntil.getTime() > Date.now();
        const trialDays = settings?.trial_days ?? 3;
        const trialDay = trialStartedAt
          ? Math.min(
              trialDays,
              Math.floor((Date.now() - trialStartedAt.getTime()) / (24 * 60 * 60 * 1000)) + 1,
            )
          : 1;

        const planCode = profile?.plan_code ?? "free_trial";
        const canUseReentry = isAdmin
          ? settings?.reentry_access_admin !== false
          : planCode === "elite"
            ? settings?.reentry_access_elite !== false
            : planCode === "pro"
              ? settings?.reentry_access_pro === true
              : settings?.reentry_access_trial === true;
        const canUseMentorNote = isAdmin
          ? settings?.mentor_note_access_admin !== false
          : planCode === "elite"
            ? settings?.mentor_note_access_elite !== false
            : planCode === "pro"
              ? settings?.mentor_note_access_pro !== false
              : settings?.mentor_note_access_trial !== false;

        return Response.json({
          isAdmin,
          planCode,
          subscriptionStatus: profile?.subscription_status ?? "none",
          hasUnlimitedScans: !!profile?.has_unlimited_scans,
          trialEnabled: settings?.trial_enabled === true,
          trialDay,
          trialDays,
          trialEndsAt: profile?.trial_ends_at ?? null,
          manualAccessUntil: profile?.manual_access_until ?? null,
          manualAccessActive,
          trialExpired:
            !isAdmin &&
            !manualAccessActive &&
            !!trialEndsAt &&
            Date.now() > trialEndsAt.getTime() &&
            (profile?.plan_code ?? "free_trial") === "free_trial",
          dailyLimit: settings?.trial_scan_limit_daily ?? 5,
          usedToday: usedToday ?? 0,
          maxPictureUploadsPerDay: settings?.trial_picture_limit_daily ?? 1,
          canUseReentry,
          canUseMentorNote,
        });
      },
      PATCH: async ({ request }) => {
        let userId: string;
        try {
          ({ userId } = await authenticate(request));
        } catch (e) {
          return toErrorResponse(e, "trial-status");
        }
        if (new URL(request.url).searchParams.get("notifications") !== "1")
          return new Response("Not found", { status: 404 });
        const body = (await request.json().catch(() => null)) as {
          enabled?: boolean;
          fcmToken?: string;
        } | null;
        if (!body || typeof body.enabled !== "boolean")
          return new Response("enabled is required", { status: 400 });
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        if (!body.enabled) {
          const { error } = await supabaseAdmin
            .from("push_subscriptions")
            .update({ enabled: false, updated_at: new Date().toISOString() })
            .eq("user_id", userId);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ enabled: false });
        }
        const token = typeof body.fcmToken === "string" ? body.fcmToken.trim() : "";
        if (token.length < 20 || token.length > 4096)
          return new Response("A valid Firebase browser token is required", { status: 400 });
        await supabaseAdmin
          .from("push_subscriptions")
          .update({ enabled: false, updated_at: new Date().toISOString() })
          .eq("user_id", userId);
        const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
          {
            user_id: userId,
            fcm_token: token,
            enabled: true,
            platform: "web",
            updated_at: new Date().toISOString(),
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: "fcm_token" },
        );
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ enabled: true });
      },
    },
  },
});
