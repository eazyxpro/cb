import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

async function guard(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
}

export const Route = createFileRoute("/api/strategies")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategies: data });
      },
      POST: async ({ request }) => {
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          name?: string;
          category?: string;
          description?: string;
          short_code?: string;
          weight?: number;
        };
        if (!body.name?.trim()) return new Response("Name required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const w = Math.max(1, Math.min(10, Number(body.weight ?? 1) || 1));
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .insert({
            name: body.name.trim(),
            category: body.category?.trim() || null,
            description: body.description?.trim() || null,
            short_code: body.short_code?.trim().toUpperCase() || null,
            weight: w,
          })
          .select()
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategy: data });
      },
      PATCH: async ({ request }) => {
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          id: string;
          enabled?: boolean;
          name?: string;
          category?: string;
          description?: string;
          short_code?: string;
          weight?: number;
        };
        if (!body.id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const patch: {
          enabled?: boolean;
          name?: string;
          category?: string | null;
          description?: string | null;
          short_code?: string | null;
          weight?: number;
        } = {};
        if (typeof body.enabled === "boolean") patch.enabled = body.enabled;
        if (body.name !== undefined) patch.name = body.name;
        if (body.category !== undefined) patch.category = body.category;
        if (body.description !== undefined) patch.description = body.description;
        if (body.short_code !== undefined)
          patch.short_code = body.short_code?.trim().toUpperCase() || null;
        if (body.weight !== undefined)
          patch.weight = Math.max(1, Math.min(10, Number(body.weight) || 1));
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
        try {
          await guard(request);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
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
