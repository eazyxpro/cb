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

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const db = supabaseAdmin as unknown as {
          from: (table: string) => any;
        };
        let q = db
          .from("profiles")
          .select("id, email, full_name, avatar_url, status, created_at, updated_at, has_unlimited_scans, plan_code, subscription_status")
          .order("created_at", { ascending: false })
          .limit(500);
        if (status && status !== "all") q = q.eq("status", status);
        if (search) q = q.or(`email.ilike.%${search}%,full_name.ilike.%${search}%`);
        const { data: profiles, error } = await q;
        if (error) return new Response(error.message, { status: 500 });

        const rows = (profiles ?? []) as Array<Record<string, any>>;
        const ids = rows.map((p) => p.id as string);
        let rolesById: Record<string, string[]> = {};
        if (ids.length) {
          const { data: roles } = await db
            .from("user_roles")
            .select("user_id, role")
            .in("user_id", ids);
          rolesById = ((roles ?? []) as Array<{ user_id: string; role: string }>).reduce<Record<string, string[]>>((acc, r) => {
            (acc[r.user_id] ??= []).push(r.role);
            return acc;
          }, {});
        }

        // Count of analyses per user (activity signal)
        let activityById: Record<string, number> = {};
        if (ids.length) {
          const { data: acts } = await db
            .from("analyses")
            .select("user_id")
            .in("user_id", ids);
          activityById = ((acts ?? []) as Array<{ user_id: string | null }>).reduce<Record<string, number>>((acc, a) => {
            if (a.user_id) acc[a.user_id] = (acc[a.user_id] ?? 0) + 1;
            return acc;
          }, {});
        }

        // Remaining gifted bonus scans per user (active scan_pack entitlements).
        let bonusById: Record<string, number> = {};
        if (ids.length) {
          const { data: packs } = await db
            .from("scan_entitlements")
            .select("user_id, scans_total, scans_used, active, entitlement_type")
            .in("user_id", ids)
            .eq("entitlement_type", "scan_pack")
            .eq("active", true);
          bonusById = ((packs ?? []) as Array<{ user_id: string; scans_total: number | null; scans_used: number }>).reduce<Record<string, number>>((acc, p) => {
            const remaining = p.scans_total == null ? 0 : Math.max(0, p.scans_total - p.scans_used);
            acc[p.user_id] = (acc[p.user_id] ?? 0) + remaining;
            return acc;
          }, {});
        }

        return Response.json({
          users: rows.map((p) => ({
            ...p,
            roles: rolesById[p.id as string] ?? [],
            scan_count: activityById[p.id as string] ?? 0,
            bonus_scans_remaining: bonusById[p.id as string] ?? 0,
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
          giftScans?: number;
          convertToPlan?: "pro" | "elite";
        };
        if (!body.id) return new Response("Bad request", { status: 400 });
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const db = supabaseAdmin as unknown as { from: (table: string) => any };

        const { data: actorRoles } = await db
          .from("user_roles")
          .select("role")
          .eq("user_id", auth.userId);
        const isSuperAdmin = ((actorRoles ?? []) as Array<{ role: string }>).some((r) => r.role === "super_admin");

        if (body.status) {
          if (!["pending", "approved", "rejected", "suspended"].includes(body.status)) return new Response("Bad request", { status: 400 });
          const { error } = await db.from("profiles").update({ status: body.status }).eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          await db.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "profile_status", metadata: { status: body.status } });
        }

        if (typeof body.unlimitedScans === "boolean") {
          const { error } = await db.from("profiles").update({ has_unlimited_scans: body.unlimitedScans }).eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          await db.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "unlimited_scans", metadata: { enabled: body.unlimitedScans } });
        }

        if (typeof body.giftScans === "number") {
          const amount = Math.floor(body.giftScans);
          if (!Number.isFinite(amount) || amount <= 0 || amount > 1000) {
            return new Response("giftScans must be a whole number between 1 and 1000", { status: 400 });
          }
          const { data: targetProfile } = await db.from("profiles").select("email").eq("id", body.id).maybeSingle();
          const { error } = await db.from("scan_entitlements").insert({
            user_id: body.id,
            email: targetProfile?.email ?? null,
            entitlement_type: "scan_pack",
            scans_total: amount,
            scans_used: 0,
            active: true,
          });
          if (error) return new Response(error.message, { status: 500 });
          await db.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "gift_scans", metadata: { amount } });
        }

        if (body.convertToPlan) {
          const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
          const { error } = await db
            .from("profiles")
            .update({ plan_code: body.convertToPlan, subscription_status: "active", subscription_expires_at: expiresAt, retention_delete_after: null })
            .eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          await db.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: "manual_plan_conversion", metadata: { plan: body.convertToPlan } });
        }

        if (body.roleAction) {
          if (!isSuperAdmin) return new Response("Only Super Admins can change admin roles", { status: 403 });
          if (body.roleAction === "grant_admin") {
            const { error } = await db.from("user_roles").upsert({ user_id: body.id, role: "admin" });
            if (error) return new Response(error.message, { status: 500 });
          } else {
            const { error } = await db.from("user_roles").delete().eq("user_id", body.id).eq("role", "admin");
            if (error) return new Response(error.message, { status: 500 });
          }
          await db.from("user_activity").insert({ actor_user_id: auth.userId, target_user_id: body.id, action: body.roleAction, metadata: {} });
        }

        return Response.json({ ok: true });
      },
    },
  },
});
