import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/testimonial-reactions")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (e) {
          return toErrorResponse(e, "testimonial-reactions");
        }

        const body = (await request.json().catch(() => null)) as null | { testimonial_id?: string };
        if (!body?.testimonial_id) return new Response("testimonial_id required", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };

        const { data: existing } = await db
          .from("testimonial_reactions")
          .select("id")
          .eq("testimonial_id", body.testimonial_id)
          .eq("user_id", userId)
          .maybeSingle();

        if (existing) {
          const { error } = await db.from("testimonial_reactions").delete().eq("id", existing.id);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ reacted: false });
        }

        const { error } = await db
          .from("testimonial_reactions")
          .insert({ testimonial_id: body.testimonial_id, user_id: userId });
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ reacted: true });
      },
    },
  },
});
