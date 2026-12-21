import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/app-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin
          .from("app_settings")
          .select("maintenance_mode, publish_mode, maintenance_access_mode")
          .eq("id", "default")
          .maybeSingle();
        const maintenanceMode = data?.maintenance_mode ?? false;
        const publishMode = data?.publish_mode ?? true;
        const accessMode = data?.maintenance_access_mode ?? "admins";
        if (error)
          return Response.json({
            maintenance_mode: false,
            publish_mode: true,
            allowed: true,
            maintenance_access_mode: "everyone",
          });

        let allowed = !maintenanceMode;
        let role = "anonymous";
        let planCode = "anonymous";
        try {
          const auth = await authenticate(request);
          const { data: roles } = await supabaseAdmin
            .from("user_roles")
            .select("role")
            .eq("user_id", auth.userId);
          const roleList = ((roles ?? []) as Array<{ role: string }>).map((r) => r.role);
          const isAdmin = roleList.includes("admin") || roleList.includes("super_admin");
          role = roleList.includes("super_admin") ? "super_admin" : isAdmin ? "admin" : "user";
          const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("plan_code, subscription_status")
            .eq("id", auth.userId)
            .maybeSingle();
          planCode = profile?.plan_code ?? "free_trial";
          if (maintenanceMode) {
            allowed =
              accessMode === "everyone" ||
              (accessMode === "admins" && isAdmin) ||
              (accessMode === "paid" && (isAdmin || ["pro", "elite"].includes(planCode))) ||
              (accessMode === "trial" && (isAdmin || planCode === "free_trial"));
          }
        } catch {
          allowed = maintenanceMode ? accessMode === "everyone" : true;
        }
        return Response.json({
          maintenance_mode: maintenanceMode,
          publish_mode: publishMode,
          maintenance_access_mode: accessMode,
          allowed,
          role,
          planCode,
        });
      },
    },
  },
});
