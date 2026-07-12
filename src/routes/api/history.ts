import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/history")({
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("analyses")
          .select("id, pair, verdict, confidence, confidence_score, matched_strategy_id, image_count, created_at, result_json")
          .order("created_at", { ascending: false })
          .limit(100);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ analyses: data });
      },
    },
  },
});
