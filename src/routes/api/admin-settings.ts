import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/admin-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("app_settings").select("*").eq("id", "default").maybeSingle();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ settings: data });
      },

      PATCH: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          trial_enabled?: boolean;
          trial_days?: number;
          trial_scan_limit_daily?: number | null;
          trial_scan_limit_total?: number | null;
        };

        const update: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: auth.userId };
        if (typeof body.trial_enabled === "boolean") update.trial_enabled = body.trial_enabled;
        if (typeof body.trial_days === "number" && body.trial_days > 0 && body.trial_days <= 90) update.trial_days = Math.floor(body.trial_days);
        if (body.trial_scan_limit_daily === null || (typeof body.trial_scan_limit_daily === "number" && body.trial_scan_limit_daily > 0)) {
          update.trial_scan_limit_daily = body.trial_scan_limit_daily;
        }
        if (body.trial_scan_limit_total === null || (typeof body.trial_scan_limit_total === "number" && body.trial_scan_limit_total > 0)) {
          update.trial_scan_limit_total = body.trial_scan_limit_total;
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.from("app_settings").update(update).eq("id", "default").select("*").maybeSingle();
        if (error) return new Response(error.message, { status: 500 });

        await supabaseAdmin.from("user_activity").insert({ actor_user_id: auth.userId, action: "update_trial_settings", metadata: update });

        return Response.json({ settings: data });
      },
    },
  },
});
