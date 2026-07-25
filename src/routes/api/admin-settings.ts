import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import type { Json } from "@/integrations/supabase/types";

type NewsKind = "market_update" | "economic_event";
type NewsImpact = "low" | "medium" | "high";

function validNewsBody(body: unknown): { title: string; summary: string; kind: NewsKind; impact: NewsImpact; scheduledFor: string | null; sourceUrl: string | null; published: boolean } | Response {
  if (!body || typeof body !== "object") return new Response("Invalid request body", { status: 400 });
  const value = body as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const summary = typeof value.summary === "string" ? value.summary.trim() : "";
  const kind = value.kind === "economic_event" ? "economic_event" : value.kind === "market_update" ? "market_update" : null;
  const impact = ["low", "medium", "high"].includes(String(value.impact)) ? value.impact as NewsImpact : null;
  const scheduledFor = typeof value.scheduledFor === "string" && value.scheduledFor ? new Date(value.scheduledFor) : null;
  const sourceUrl = typeof value.sourceUrl === "string" && value.sourceUrl.trim() ? value.sourceUrl.trim() : null;
  if (!title || title.length > 180 || !summary || summary.length > 3000 || !kind || !impact || (scheduledFor && Number.isNaN(scheduledFor.getTime()))) return new Response("Invalid news item", { status: 400 });
  if (sourceUrl) {
    try { new URL(sourceUrl); } catch { return new Response("Invalid source URL", { status: 400 }); }
  }
  return { title, summary, kind, impact, scheduledFor: scheduledFor?.toISOString() ?? null, sourceUrl, published: value.published === true };
}

export const Route = createFileRoute("/api/admin-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const query = new URL(request.url).searchParams;
        if (query.get("push") === "1") {
          const { count: enabled, error: enabledError } = await supabaseAdmin.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("enabled", true);
          const { data: latest, error: latestError } = await supabaseAdmin.from("push_subscriptions").select("updated_at").eq("enabled", true).order("updated_at", { ascending: false }).limit(1).maybeSingle();
          if (enabledError || latestError) return new Response((enabledError ?? latestError)?.message ?? "Unable to load push status", { status: 500 });
          return Response.json({ enabledSubscriptions: enabled ?? 0, latestEnabledAt: latest?.updated_at ?? null });
        }
        if (query.get("integrations") === "1") {
          const envSet = (...names: string[]) => names.some((name) => Boolean(process.env[name]?.trim()));
          const paystackKey = process.env.PAYSTACK_SECRET_KEY ?? "";
          return Response.json({
            integrations: [
              { name: "Supabase service access", configured: envSet("SUPABASE_SERVICE_ROLE_KEY") },
              { name: "Gemini AI", configured: envSet("GEMINI_API_KEY") },
              { name: "Google Sign-In", configured: process.env.VITE_ENABLE_GOOGLE_OAUTH === "true" },
              { name: "Telegram", configured: envSet("TELEGRAM_BOT_TOKEN") && envSet("TELEGRAM_CHANNEL_CHAT_ID") },
              { name: "Paystack", configured: Boolean(paystackKey), detail: paystackKey.startsWith("sk_live_") ? "Live key configured" : paystackKey.startsWith("sk_test_") ? "Test key configured" : undefined },
              { name: "Firebase Web Push", configured: envSet("VITE_FIREBASE_API_KEY") && envSet("VITE_FIREBASE_VAPID_KEY") },
            ],
          });
        }
        if (query.get("ai") === "1") {
          const { getAiConfigStatus } = await import("@/lib/ai-gateway.server");
          return Response.json({ ai: await getAiConfigStatus() });
        }

        if (query.get("news") === "1") {
          const { data, error } = await supabaseAdmin.from("market_news").select("*").order("scheduled_for", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(200);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ items: data ?? [] });
        }
        const { data, error } = await supabaseAdmin.from("app_settings").select("*").eq("id", "default").maybeSingle();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ settings: data });
      },

      POST: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const q = new URL(request.url).searchParams;
        if (q.get("ai") === "1") {
          const body = (await request.json().catch(() => ({}))) as { gemini_api_key?: unknown; gemini_model?: unknown; clear?: unknown };
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: auth.userId };
          if (body.clear === true) {
            patch.gemini_api_key = null;
          } else if (typeof body.gemini_api_key === "string" && body.gemini_api_key.trim()) {
            const key = body.gemini_api_key.trim();
            if (key.length < 20 || key.length > 200) return new Response("Key does not look like a valid Gemini API key.", { status: 400 });
            patch.gemini_api_key = key;
          }
          if (typeof body.gemini_model === "string" && body.gemini_model.trim()) {
            patch.gemini_model = body.gemini_model.trim().slice(0, 80);
          }
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const supabaseAdmin = _saRaw as any;
          await supabaseAdmin.from("app_settings").upsert({ id: "default", ...patch }, { onConflict: "id" });
          const { clearAiGatewayCache, getAiConfigStatus } = await import("@/lib/ai-gateway.server");
          clearAiGatewayCache();
          return Response.json({ ai: await getAiConfigStatus() });
        }
        if (q.get("news") !== "1") return new Response("Not found", { status: 404 });
        const payload = validNewsBody(await request.json().catch(() => null));
        if (payload instanceof Response) return payload;
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin.from("market_news").insert({ title: payload.title, summary: payload.summary, kind: payload.kind, impact: payload.impact, scheduled_for: payload.scheduledFor, source_url: payload.sourceUrl, published: payload.published, created_by: auth.userId }).select().single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ item: data }, { status: 201 });

      },

      PATCH: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json()) as {
          id?: string;
          trial_enabled?: boolean;
          trial_days?: number;
          trial_scan_limit_daily?: number | null;
          trial_scan_limit_total?: number | null;
        };

        if (new URL(request.url).searchParams.get("news") === "1") {
          if (!body.id) return new Response("id required", { status: 400 });
          const payload = validNewsBody(body);
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
          const { data, error } = await supabaseAdmin.from("market_news").update({ title: payload.title, summary: payload.summary, kind: payload.kind, impact: payload.impact, scheduled_for: payload.scheduledFor, source_url: payload.sourceUrl, published: payload.published, updated_at: new Date().toISOString() }).eq("id", body.id).select().single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ item: data });
        }

        const update: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: auth.userId };
        if (typeof body.trial_enabled === "boolean") update.trial_enabled = body.trial_enabled;
        if (typeof body.trial_days === "number" && body.trial_days > 0 && body.trial_days <= 90) update.trial_days = Math.floor(body.trial_days);
        if (body.trial_scan_limit_daily === null || (typeof body.trial_scan_limit_daily === "number" && body.trial_scan_limit_daily > 0)) {
          update.trial_scan_limit_daily = body.trial_scan_limit_daily;
        }
        if (body.trial_scan_limit_total === null || (typeof body.trial_scan_limit_total === "number" && body.trial_scan_limit_total > 0)) {
          update.trial_scan_limit_total = body.trial_scan_limit_total;
        }

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin.from("app_settings").update(update).eq("id", "default").select("*").maybeSingle();
        if (error) return new Response(error.message, { status: 500 });

        const auditMetadata = update as unknown as Json;
        await supabaseAdmin.from("user_activity").insert({ actor_user_id: auth.userId, action: "update_trial_settings", metadata: auditMetadata });

        return Response.json({ settings: data });
      },

      DELETE: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        if (new URL(request.url).searchParams.get("news") !== "1") return new Response("Not found", { status: 404 });
        const { id } = await request.json().catch(() => ({})) as { id?: string };
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const { error } = await supabaseAdmin.from("market_news").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
