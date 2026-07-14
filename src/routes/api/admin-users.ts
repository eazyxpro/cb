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
          .select("id, email, full_name, avatar_url, status, created_at, updated_at")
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
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as { id: string; status: ProfileStatus };
        if (!body.id || !["pending", "approved", "rejected", "suspended"].includes(body.status)) {
          return new Response("Bad request", { status: 400 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ status: body.status })
          .eq("id", body.id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
