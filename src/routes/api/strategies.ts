import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/strategies")({
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategies: data });
      },
      POST: async ({ request }) => {
        const body = (await request.json()) as {
          name?: string;
          category?: string;
          description?: string;
        };
        if (!body.name?.trim()) return new Response("Name required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .insert({
            name: body.name.trim(),
            category: body.category?.trim() || null,
            description: body.description?.trim() || null,
          })
          .select()
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategy: data });
      },
      PATCH: async ({ request }) => {
        const body = (await request.json()) as {
          id: string;
          enabled?: boolean;
          name?: string;
          category?: string;
          description?: string;
        };
        if (!body.id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const patch: {
          enabled?: boolean;
          name?: string;
          category?: string | null;
          description?: string | null;
        } = {};
        if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
        if (body.name !== undefined) patch.name = body.name;
        if (body.category !== undefined) patch.category = body.category;
        if (body.description !== undefined) patch.description = body.description;
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .update(patch)
          .eq("id", body.id)
          .select()
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategy: data });
      },
      DELETE: async ({ request }) => {
        const { id } = (await request.json()) as { id: string };
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("strategies").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
