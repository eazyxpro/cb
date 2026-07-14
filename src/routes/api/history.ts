import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/history")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          ({ userId } = await authenticate(request));
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Check if admin — admins see everything
        const { data: roles } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);
        const isAdmin = (roles ?? []).some(
          (r) => r.role === "admin" || r.role === "super_admin",
        );

        let q = supabaseAdmin
          .from("analyses")
          .select(
            "id, pair, verdict, confidence, confidence_score, matched_strategy_id, image_count, created_at, result_json, user_id, mode",
          )
          .order("created_at", { ascending: false })
          .limit(100);
        if (!isAdmin) q = q.eq("user_id", userId);
        const { data, error } = await q;
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ analyses: data });
      },
    },
  },
});
