import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import {
  getTelegramConfig,
  publicTestimonialCaption,
  sendTelegramPhotos,
  testimonialCaption,
} from "@/lib/telegram.server";

const MAX_IMAGES = 6;

async function tryAuth(request: Request) {
  try {
    return await authenticate(request);
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/testimonials")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const status = url.searchParams.get("status");
        const auth = await tryAuth(request);
        let isAdmin = false;
        if (auth) {
          try {
            await requireAdmin(auth);
            isAdmin = true;
          } catch {
            /* public */
          }
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        let q = db
          .from("testimonials")
          .select(
            "id, user_id, display_name, plan_label, comment, image_urls, status, email, created_at, reviewed_at, country_code, country_name, country_flag, rating",
          )
          .order("created_at", { ascending: false })
          .limit(100);
        if (isAdmin && status) q = q.eq("status", status);
        else q = q.eq("status", "approved");
        const { data, error } = await q;
        if (error) return new Response(error.message, { status: 500 });

        const rows = (data ?? []) as Array<Record<string, any>>;

        // "Verified Customer" is computed from real payment history — never
        // trusted from what the submitter typed in plan_label.
        const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
        let verifiedUserIds = new Set<string>();
        if (userIds.length) {
          const { data: payments } = await db
            .from("payments")
            .select("user_id")
            .eq("status", "success")
            .in("user_id", userIds);
          verifiedUserIds = new Set(
            ((payments ?? []) as Array<{ user_id: string }>).map((p) => p.user_id),
          );
        }

        // Reaction counts + whether the current logged-in user has reacted.
        const testimonialIds = rows.map((r) => r.id);
        const countByTestimonial: Record<string, number> = {};
        const reactedByCurrentUser = new Set<string>();
        if (testimonialIds.length) {
          const { data: reactions } = await db
            .from("testimonial_reactions")
            .select("testimonial_id, user_id")
            .in("testimonial_id", testimonialIds);
          for (const r of (reactions ?? []) as Array<{ testimonial_id: string; user_id: string }>) {
            countByTestimonial[r.testimonial_id] = (countByTestimonial[r.testimonial_id] ?? 0) + 1;
            if (auth && r.user_id === auth.userId) reactedByCurrentUser.add(r.testimonial_id);
          }
        }

        for (const row of rows) {
          row.verified = row.user_id ? verifiedUserIds.has(row.user_id) : false;
          row.reaction_count = countByTestimonial[row.id] ?? 0;
          row.reacted_by_me = reactedByCurrentUser.has(row.id);
          if (!isAdmin) {
            delete row.email;
            delete row.user_id;
          }
        }

        return Response.json({ testimonials: rows });
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as null | {
          display_name?: string;
          comment?: string;
          plan_label?: string;
          email?: string;
          images?: string[];
          country_code?: string;
          country_name?: string;
          country_flag?: string;
          rating?: number;
        };
        if (!body) return new Response("bad body", { status: 400 });
        const images = Array.isArray(body.images)
          ? body.images
              .filter((x) => typeof x === "string" && x.startsWith("data:image/"))
              .slice(0, MAX_IMAGES)
          : [];
        if (images.length === 0)
          return new Response("at least one image required", { status: 400 });
        const auth = await tryAuth(request);
        const emailInput = auth ? "" : (body.email ?? "");
        const email = emailInput.toString().trim().slice(0, 160) || null;
        const row = {
          user_id: auth?.userId ?? null,
          email,
          display_name: (body.display_name ?? "").toString().trim().slice(0, 40) || null,
          comment: (body.comment ?? "").toString().trim().slice(0, 800) || null,
          plan_label:
            (body.plan_label ?? "Free Trial").toString().trim().slice(0, 40) || "Free Trial",
          country_code:
            (body.country_code ?? "").toString().trim().slice(0, 2).toUpperCase() || null,
          country_name: (body.country_name ?? "").toString().trim().slice(0, 80) || null,
          country_flag: (body.country_flag ?? "").toString().trim().slice(0, 8) || null,
          rating: Math.max(1, Math.min(5, Math.floor(Number(body.rating) || 5))),
          image_urls: images,
          status: "pending",
        };
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        const { data, error } = await db.from("testimonials").insert(row).select("*").single();
        if (error) return new Response(error.message, { status: 500 });
        const cfg = getTelegramConfig();
        if (cfg.botToken && cfg.adminGroupChatId) {
          try {
            const result = await sendTelegramPhotos(
              cfg.adminGroupChatId,
              images,
              testimonialCaption(data),
            );
            await db
              .from("testimonials")
              .update({
                telegram_admin_message_id: String(
                  Array.isArray(result) ? result[0]?.message_id : (result?.message_id ?? ""),
                ),
              })
              .eq("id", data.id);
          } catch (e) {
            console.error("Telegram testimonial notification failed", e);
          }
        }
        return Response.json({ ok: true, testimonial: { id: data.id, status: "pending" } });
      },
      PATCH: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json().catch(() => null)) as null | {
          id?: string;
          action?: "approve" | "reject";
        };
        if (!body?.id || !body.action)
          return new Response("id and action required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        const { data: current, error: loadError } = await db
          .from("testimonials")
          .select("*")
          .eq("id", body.id)
          .single();
        if (loadError) return new Response(loadError.message, { status: 500 });
        if (body.action === "reject") {
          const { error } = await db
            .from("testimonials")
            .update({
              status: "rejected",
              reviewed_by: auth.userId,
              reviewed_at: new Date().toISOString(),
            })
            .eq("id", body.id);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true });
        }
        let messageId = null;
        const cfg = getTelegramConfig();
        if (!cfg.configured)
          return Response.json(
            { ok: false, missing: cfg.missing, error: "Telegram not configured" },
            { status: 400 },
          );
        const result = await sendTelegramPhotos(
          cfg.channelChatId!,
          current.image_urls ?? [],
          publicTestimonialCaption(current),
        );
        messageId = String(
          Array.isArray(result) ? result[0]?.message_id : (result?.message_id ?? ""),
        );
        const { error } = await db
          .from("testimonials")
          .update({
            status: "approved",
            telegram_channel_message_id: messageId,
            reviewed_by: auth.userId,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", body.id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
      DELETE: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const id = new URL(request.url).searchParams.get("id");
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        const { error } = await db.from("testimonials").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
