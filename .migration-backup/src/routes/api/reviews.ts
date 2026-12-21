import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/reviews")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const admin = supabaseAdmin as any;
          const { data, error } = await admin
            .from("reviews")
            .select("id, name, avatar_url, country_code, comment, created_at")
            .order("created_at", { ascending: false })
            .limit(50);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ reviews: data ?? [] });
        } catch (error) {
          console.error("[reviews] Unable to load reviews:", (error as Error).message);
          return Response.json({ reviews: [] });
        }
      },
      POST: async () =>
        new Response("Public review creation is disabled. Use /api/testimonials instead.", {
          status: 405,
          headers: { Allow: "GET" },
        }),
    },
  },
});
