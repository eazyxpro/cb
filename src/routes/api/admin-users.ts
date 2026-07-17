import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

async function guard(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
  return auth;
}

type ProfileStatus = "pending" | "approved" | "rejected" | "suspended";

export const Route = createFileRoute("/api/admin-users")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const url = new URL(request.url);
        const search = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
        const status = url.searchParams.get("status") as ProfileStatus | "all" | null;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let q = supabaseAdmin
          .from("profiles")
          .select("id, email, full_name, avatar_url, status, created_at, updated_at, has_unlimited_scans, plan_code, subscription_status")
          .order("created_at", { ascending: false })
          .limit(500);
        if (status && status !== "all") q = q.eq("status", status);
        if (search) q = q.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
        const { data: profiles, error } = await q;
        if (error) return new Response(error.message, { status: 500 });

        const ids = (profiles ?? []).map((p) => p.id);
        let rolesById: Record<string, string[]> = {};
        if (ids.length) {
          const { data: roles } = await supabaseAdmin
            .from("user_roles")
            .select("user_id, role")
            .in("user_id", ids);
          rolesById = (roles ?? []).reduce<Record<string, string[]>>((acc, r) => {
            (acc[r.user_id] ??= []).push(r.role as string);
            return acc;
          }, {});
        }

        // Count of analyses per user (activity signal)
        let activityById: Record<string, number> = {};
        if (ids.length) {
          const { data: acts } = await supabaseAdmin
            .from("analyses")
            .select("user_id")
            .in("user_id", ids);
          activityById = (acts ?? []).reduce<Record<string, number>>((acc, a) => {
            if (a.user_id) acc[a.user_id] = (acc[a.user_id] ?? 0) + 1;
            return acc;
          }, {});
        }

        return Response.json({
          users: (profiles ?? []).map((p) => ({
            ...p,
            roles: rolesById[p.id] ?? [],
            scan_count: activityById[p.id] ?? 0,
          })),
        });
      },
      PATCH: async ({ request }) => {
        let auth;
        try {
          auth = await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          id: string;
          status?: ProfileStatus;
          roleAction?: "grant_admin" | "revoke_admin";
          unlimitedScans?: boolean;
        };
        if (!body.id) return new Response("Bad request", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: actorRoles } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", auth.userId);
        const isSuperAdmin = (actorRoles ?? []).some((r) => r.role === "super_admin");

        if (body.status) {
          if (!["pending", "approved", "rejected", "suspended"].includes(body.status)) return new Response("Bad request", { status: 400 });
          const { error } = await supabaseAdmin.from("profiles").update({ status: body.status }).eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          await supabaseAdmin.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "profile_status", metadata: { status: body.status } });
        }

        if (typeof body.unlimitedScans === "boolean") {
          const { error } = await supabaseAdmin.from("profiles").update({ has_unlimited_scans: body.unlimitedScans }).eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          await supabaseAdmin.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "unlimited_scans", metadata: { enabled: body.unlimitedScans } });
        }

        if (body.roleAction) {
          if (!isSuperAdmin) return new Response("Only Super Admins can change admin roles", { status: 403 });
          if (body.roleAction === "grant_admin") {
            const { error } = await supabaseAdmin.from("user_roles").upsert({ user_id: body.id, role: "admin" });
            if (error) return new Response(error.message, { status: 500 });
          } else {
            const { error } = await supabaseAdmin.from("user_roles").delete().eq("user_id", body.id).eq("role", "admin");
            if (error) return new Response(error.message, { status: 500 });
          }
          await supabaseAdmin.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: body.roleAction, metadata: {} });
        }

        return Response.json({ ok: true });
      },
    },
  },
});
