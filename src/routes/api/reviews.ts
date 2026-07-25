import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/reviews")({
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const admin = supabaseAdmin as any;
        const { data, error } = await admin
          .from("reviews")
          .select("id, name, avatar_url, country_code, comment, created_at")
          .order("created_at", { ascending: false })
          .limit(50);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ reviews: data ?? [] });
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as
          | { name?: string; avatar_url?: string | null; comment?: string }
          | null;
        if (!body) return new Response("bad body", { status: 400 });
        const name = (body.name ?? "").toString().trim().slice(0, 40);
        const comment = (body.comment ?? "").toString().trim().slice(0, 400);
        let avatar_url: string | null = (body.avatar_url ?? "").toString().trim() || null;
        if (avatar_url && !/^https?:\/\//i.test(avatar_url)) avatar_url = null;
        if (!name || !comment) return new Response("name and comment required", { status: 400 });

        const cf =
          request.headers.get("cf-ipcountry") ||
          request.headers.get("x-vercel-ip-country") ||
          null;
        const country_code = cf && /^[A-Za-z]{2}$/.test(cf) ? cf.toUpperCase() : null;

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const admin = supabaseAdmin as any;
        const { data, error } = await admin
          .from("reviews")
          .insert({ name, avatar_url, comment, country_code })
          .select("id, name, avatar_url, country_code, comment, created_at")
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ review: data });
      },
    },
  },
});

