import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import type { Json } from "@/integrations/supabase/types";

type NewsKind = "market_update" | "economic_event";
type NewsImpact = "low" | "medium" | "high";

function isMissingSchema(error: unknown) {
  const value = error as { code?: string; message?: string } | null;
  const message = value?.message ?? "";
  return (
    value?.code === "42703" ||
    value?.code === "42P01" ||
    value?.code === "PGRST204" ||
    value?.code === "PGRST205" ||
    message.includes("schema cache") ||
    message.toLowerCase().includes("could not find") ||
    message.includes("does not exist")
  );
}

function missingColumnMessage(error: unknown, column: string) {
  const value = error as { message?: string } | null;
  return (value?.message ?? "").toLowerCase().includes(column.toLowerCase());
}

function validNewsBody(body: unknown):
  | {
      title: string;
      summary: string;
      kind: NewsKind;
      impact: NewsImpact;
      scheduledFor: string | null;
      sourceUrl: string | null;
      published: boolean;
    }
  | Response {
  if (!body || typeof body !== "object")
    return new Response("Invalid request body", { status: 400 });
  const value = body as Record<string, unknown>;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const summary = typeof value.summary === "string" ? value.summary.trim() : "";
  const kind =
    value.kind === "economic_event"
      ? "economic_event"
      : value.kind === "market_update"
        ? "market_update"
        : null;
  const impact = ["low", "medium", "high"].includes(String(value.impact))
    ? (value.impact as NewsImpact)
    : null;
  const scheduledFor =
    typeof value.scheduledFor === "string" && value.scheduledFor
      ? new Date(value.scheduledFor)
      : null;
  const sourceUrl =
    typeof value.sourceUrl === "string" && value.sourceUrl.trim() ? value.sourceUrl.trim() : null;
  if (
    !title ||
    title.length > 180 ||
    !summary ||
    summary.length > 3000 ||
    !kind ||
    !impact ||
    (scheduledFor && Number.isNaN(scheduledFor.getTime()))
  )
    return new Response("Invalid news item", { status: 400 });
  if (sourceUrl) {
    try {
      new URL(sourceUrl);
    } catch {
      return new Response("Invalid source URL", { status: 400 });
    }
  }
  return {
    title,
    summary,
    kind,
    impact,
    scheduledFor: scheduledFor?.toISOString() ?? null,
    sourceUrl,
    published: value.published === true,
  };
}

type BrokerBody = {
  id?: string;
  name?: string;
  logo_url?: string | null;
  description?: string;
  feature_1?: string | null;
  feature_2?: string | null;
  feature_3?: string | null;
  referral_url?: string;
  referral_code?: string | null;
  enabled?: boolean;
  sort_order?: number;
};

type AnnouncementBody = {
  id?: string;
  title?: string;
  body?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  pinned?: boolean;
  hidden?: boolean;
  scheduled_at?: string | null;
  expires_at?: string | null;
};

function cleanAnnouncementBody(body: AnnouncementBody): AnnouncementBody | Response {
  const title = body.title?.trim();
  const text = body.body?.trim();
  const priority = ["low", "normal", "high", "urgent"].includes(String(body.priority))
    ? body.priority
    : "normal";
  if (!title || !text)
    return new Response("Announcement title and body are required", { status: 400 });
  return {
    title: title.slice(0, 160),
    body: text.slice(0, 3000),
    priority,
    pinned: body.pinned === true,
    hidden: body.hidden === true,
    scheduled_at: null,
    expires_at: null,
  };
}

function cleanBrokerBody(body: BrokerBody): BrokerBody | Response {
  const name = body.name?.trim();
  const description = body.description?.trim();
  const referralUrl = body.referral_url?.trim();
  if (!name || !description || !referralUrl)
    return new Response("Broker name, description, and referral URL are required", { status: 400 });
  try {
    new URL(referralUrl);
  } catch {
    return new Response("Broker referral URL is invalid", { status: 400 });
  }
  return {
    
    name: name.slice(0, 80),
    logo_url: body.logo_url?.trim() || null,
    description: description.slice(0, 500),
    feature_1: body.feature_1?.trim().slice(0, 80) || null,
    feature_2: body.feature_2?.trim().slice(0, 80) || null,
    feature_3: body.feature_3?.trim().slice(0, 80) || null,
    referral_url: referralUrl,
    referral_code: body.referral_code?.trim().slice(0, 80) || null,
    enabled: body.enabled !== false,
    sort_order: Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0,
  };
}

export const Route = createFileRoute("/api/admin-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        const supabaseAdmin = _saRaw as any;
        const query = new URL(request.url).searchParams;
        if (query.get("announcements") === "1") {
          const { data, error } = await supabaseAdmin
            .from("announcements")
            .select("id, title, body, priority, pinned, scheduled_at, expires_at, created_at")
            .eq("hidden", false)
            .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
            .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
            .order("pinned", { ascending: false })
            .order("created_at", { ascending: false });
          if (error && isMissingSchema(error)) return Response.json({ announcements: [] });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ announcements: data ?? [] });
        }
        if (query.get("brokers") === "1") {
          const { data, error } = await supabaseAdmin
            .from("recommended_brokers")
            .select(
              "id, name, logo_url, description, feature_1, feature_2, feature_3, referral_url, referral_code, sort_order",
            )
            .eq("enabled", true)
            .neq("name", "Announcement")
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true });
          if (error && isMissingSchema(error)) return Response.json({ brokers: [] });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ brokers: data ?? [] });
        }
        if (query.get("trial-public") === "1") {
          const { data, error } = await supabaseAdmin
            .from("app_settings")
            .select("trial_enabled, trial_days")
            .eq("id", "default")
            .maybeSingle();
          if (error && isMissingSchema(error))
            return Response.json({ trial_enabled: true, trial_days: 3 });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({
            trial_enabled: data?.trial_enabled ?? true,
            trial_days: data?.trial_days ?? 3,
          });
        }
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        if (query.get("announcements-admin") === "1") {
          const { data, error } = await supabaseAdmin
            .from("announcements")
            .select("*")
            .order("pinned", { ascending: false })
            .order("created_at", { ascending: false });
          if (error && isMissingSchema(error))
            return Response.json({ announcements: [], setup_required: true });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ announcements: data ?? [] });
        }
        if (query.get("brokers-admin") === "1") {
          const { data, error } = await supabaseAdmin
            .from("recommended_brokers")
            .select("*")
            .neq("name", "Announcement")
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true });
          if (error && isMissingSchema(error))
            return Response.json({ brokers: [], setup_required: true });
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ brokers: data ?? [] });
        }
        if (query.get("push") === "1") {
          const { count: enabled, error: enabledError } = await supabaseAdmin
            .from("push_subscriptions")
            .select("id", { count: "exact", head: true })
            .eq("enabled", true);
          const { data: latest, error: latestError } = await supabaseAdmin
            .from("push_subscriptions")
            .select("updated_at")
            .eq("enabled", true)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (enabledError || latestError)
            return new Response(
              (enabledError ?? latestError)?.message ?? "Unable to load push status",
              { status: 500 },
            );
          return Response.json({
            enabledSubscriptions: enabled ?? 0,
            latestEnabledAt: latest?.updated_at ?? null,
          });
        }
        if (query.get("integrations") === "1") {
          const envSet = (...names: string[]) =>
            names.some((name) => Boolean(process.env[name]?.trim()));
          const paystackKey =
            process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY_TEST || "";
          const firebasePublicConfigured =
            envSet("VITE_FIREBASE_API_KEY", "VITE_FIREBASE_WEB_API_KEY") &&
            envSet("VITE_FIREBASE_AUTH_DOMAIN") &&
            envSet("VITE_FIREBASE_PROJECT_ID") &&
            envSet("VITE_FIREBASE_MESSAGING_SENDER_ID") &&
            envSet("VITE_FIREBASE_APP_ID") &&
            envSet("VITE_FIREBASE_VAPID_KEY", "VITE_FIREBASE_WEB_PUSH_VAPID_KEY", "VITE_VAPID_KEY");
          return Response.json({
            integrations: [
              { name: "Supabase URL", configured: envSet("SUPABASE_URL", "VITE_SUPABASE_URL") },
              {
                name: "Supabase publishable key",
                configured: envSet("SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY"),
              },
              { name: "Supabase service access", configured: envSet("SUPABASE_SERVICE_ROLE_KEY") },
              {
                name: "Gemini AI",
                configured: envSet("GEMINI_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"),
                detail: process.env.GEMINI_MODEL
                  ? `Model: ${process.env.GEMINI_MODEL}`
                  : "Default model: gemini-2.0-flash",
              },
              {
                name: "Google Sign-In",
                configured:
                  envSet("VITE_ENABLE_GOOGLE_OAUTH") ||
                  envSet("GOOGLE_CLIENT_ID", "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID"),
                detail:
                  envSet("VITE_ENABLE_GOOGLE_OAUTH") ||
                  envSet("GOOGLE_CLIENT_ID", "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID")
                    ? "Google OAuth available"
                    : "If Google login works in Supabase, set VITE_ENABLE_GOOGLE_OAUTH=true so the dashboard reflects it",
              },
              {
                name: "Telegram",
                configured:
                  envSet("TELEGRAM_BOT_TOKEN") &&
                  envSet("TELEGRAM_ADMIN_GROUP_CHAT_ID") &&
                  envSet("TELEGRAM_CHANNEL_CHAT_ID"),
                detail:
                  envSet("TELEGRAM_BOT_TOKEN") &&
                  envSet("TELEGRAM_ADMIN_GROUP_CHAT_ID") &&
                  envSet("TELEGRAM_CHANNEL_CHAT_ID")
                    ? "Bot, admin group, and channel configured"
                    : "Needs bot token, admin group chat ID, and channel chat ID",
              },
              {
                name: "Paystack",
                configured: Boolean(paystackKey),
                detail: paystackKey.startsWith("sk_live_")
                  ? "Live key configured"
                  : paystackKey.startsWith("sk_test_")
                    ? "Test key configured"
                    : "Missing PAYSTACK_SECRET_KEY or PAYSTACK_SECRET_KEY_TEST",
              },
              {
                name: "Firebase Web Push",
                configured: firebasePublicConfigured,
                detail: firebasePublicConfigured
                  ? "Browser push public config present"
                  : "Needs Firebase public web config and VAPID key",
              },
            ],
          });
        }
        if (query.get("news") === "1") {
          const { data, error } = await supabaseAdmin
            .from("market_news")
            .select("*")
            .order("scheduled_for", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: false })
            .limit(200);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ items: data ?? [] });
        }
        const { data, error } = await supabaseAdmin
          .from("app_settings")
          .select("*")
          .eq("id", "default")
          .maybeSingle();
        if (error && isMissingSchema(error)) {
          return Response.json({
            settings: {
              id: "default",
              maintenance_mode: false,
              publish_mode: true,
              maintenance_access_mode: "admins",
              trial_enabled: true,
              trial_days: 3,
              trial_scan_limit_daily: 5,
              trial_scan_limit_total: null,
              trial_picture_limit_daily: 1,
              reentry_access_trial: false,
              reentry_access_pro: false,
              reentry_access_elite: true,
              reentry_access_admin: true,
              mentor_note_access_trial: true,
              mentor_note_access_pro: true,
              mentor_note_access_elite: true,
              mentor_note_access_admin: true,
              setup_required: true,
            },
          });
        }
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ settings: data });
      },

      POST: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        if (params.get("broker-click") === "1") {
          const body = (await request.json().catch(() => null)) as { brokerId?: string } | null;
          if (!body?.brokerId) return new Response("brokerId required", { status: 400 });
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          await supabaseAdmin
            .from("broker_events")
            .insert({ broker_id: body.brokerId, event_type: "click" });
          return Response.json({ ok: true });
        }
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        if (params.get("announcements-admin") === "1") {
          const body = (await request.json().catch(() => null)) as AnnouncementBody | null;
          const payload = cleanAnnouncementBody(body ?? {});
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          const id = crypto.randomUUID();
          const withLegacyDescription = {
            id,
            ...payload,
            description: payload.body,
            created_by: auth.userId,
          };
          const modernPayload = { id, ...payload, created_by: auth.userId };
          const legacyPayload = {
            id,
            title: payload.title,
            description: payload.body,
            priority: payload.priority,
            pinned: payload.pinned,
            hidden: payload.hidden,
            created_by: auth.userId,
          };
          let result = await supabaseAdmin
            .from("announcements")
            .insert(withLegacyDescription)
            .select("*")
            .single();
          if (result.error && isMissingSchema(result.error)) {
            result = await supabaseAdmin
              .from("announcements")
              .insert(missingColumnMessage(result.error, "description") ? modernPayload : legacyPayload)
              .select("*")
              .single();
          }
          const { data, error } = result;
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ announcement: data }, { status: 201 });
        }
        if (params.get("brokers-admin") === "1") {
          const body = (await request.json().catch(() => null)) as BrokerBody | null;
          const payload = cleanBrokerBody(body ?? {});
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          const { data, error } = await supabaseAdmin
            .from("recommended_brokers")
            .insert(payload)
            .select("*")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ broker: data }, { status: 201 });
        }
        if (params.get("news") !== "1") return new Response("Not found", { status: 404 });
        const payload = validNewsBody(await request.json().catch(() => null));
        if (payload instanceof Response) return payload;
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin
          .from("market_news")
          .insert({
            title: payload.title,
            summary: payload.summary,
            kind: payload.kind,
            impact: payload.impact,
            scheduled_for: payload.scheduledFor,
            source_url: payload.sourceUrl,
            published: payload.published,
            created_by: auth.userId,
          })
          .select()
          .single();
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
          maintenance_mode?: boolean;
          publish_mode?: boolean;
          maintenance_access_mode?: "everyone" | "paid" | "trial" | "admins";
          trial_enabled?: boolean;
          trial_days?: number;
          trial_scan_limit_daily?: number | null;
          trial_scan_limit_total?: number | null;
          trial_picture_limit_daily?: number | null;
          reentry_access_trial?: boolean;
          reentry_access_pro?: boolean;
          reentry_access_elite?: boolean;
          reentry_access_admin?: boolean;
          mentor_note_access_trial?: boolean;
          mentor_note_access_pro?: boolean;
          mentor_note_access_elite?: boolean;
          mentor_note_access_admin?: boolean;
        };

        const params = new URL(request.url).searchParams;
        if (params.get("announcements-admin") === "1") {
          if (!body.id) return new Response("id required", { status: 400 });
          const payload = cleanAnnouncementBody(body as AnnouncementBody);
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          const legacyPayload = {
            title: payload.title,
            description: payload.body,
            priority: payload.priority,
            pinned: payload.pinned,
            hidden: payload.hidden,
            updated_at: new Date().toISOString(),
          };
          const modernPayload = { ...payload, updated_at: legacyPayload.updated_at };
          let result = await supabaseAdmin
            .from("announcements")
            .update({ ...payload, description: payload.body, updated_at: new Date().toISOString() })
            .eq("id", body.id)
            .select("*")
            .single();
          if (result.error && isMissingSchema(result.error)) {
            result = await supabaseAdmin
              .from("announcements")
              .update(missingColumnMessage(result.error, "description") ? modernPayload : legacyPayload)
              .eq("id", body.id)
              .select("*")
              .single();
          }
          const { data, error } = result;
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ announcement: data });
        }
        if (params.get("brokers-admin") === "1") {
          if (!body.id) return new Response("id required", { status: 400 });
          const payload = cleanBrokerBody(body as BrokerBody);
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          const { data, error } = await supabaseAdmin
            .from("recommended_brokers")
            .update(payload)
            .eq("id", body.id)
            .select("*")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ broker: data });
        }
        if (params.get("news") === "1") {
          if (!body.id) return new Response("id required", { status: 400 });
          const payload = validNewsBody(body);
          if (payload instanceof Response) return payload;
          const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
          const supabaseAdmin = _saRaw as any;
          const { data, error } = await supabaseAdmin
            .from("market_news")
            .update({
              title: payload.title,
              summary: payload.summary,
              kind: payload.kind,
              impact: payload.impact,
              scheduled_for: payload.scheduledFor,
              source_url: payload.sourceUrl,
              published: payload.published,
              updated_at: new Date().toISOString(),
            })
            .eq("id", body.id)
            .select()
            .single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ item: data });
        }

        const update: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
          updated_by: auth.userId,
        };
        if (typeof body.maintenance_mode === "boolean")
          update.maintenance_mode = body.maintenance_mode;
        if (typeof body.publish_mode === "boolean") update.publish_mode = body.publish_mode;
        if (["everyone", "paid", "trial", "admins"].includes(String(body.maintenance_access_mode)))
          update.maintenance_access_mode = body.maintenance_access_mode;
        if (typeof body.trial_enabled === "boolean") update.trial_enabled = body.trial_enabled;
        if (typeof body.trial_days === "number" && body.trial_days > 0 && body.trial_days <= 90)
          update.trial_days = Math.floor(body.trial_days);
        if (
          body.trial_scan_limit_daily === null ||
          (typeof body.trial_scan_limit_daily === "number" && body.trial_scan_limit_daily > 0)
        ) {
          update.trial_scan_limit_daily = body.trial_scan_limit_daily;
        }
        if (
          body.trial_scan_limit_total === null ||
          (typeof body.trial_scan_limit_total === "number" && body.trial_scan_limit_total > 0)
        ) {
          update.trial_scan_limit_total = body.trial_scan_limit_total;
        }
        if (
          body.trial_picture_limit_daily === null ||
          (typeof body.trial_picture_limit_daily === "number" && body.trial_picture_limit_daily > 0)
        ) {
          update.trial_picture_limit_daily = body.trial_picture_limit_daily;
        }

        for (const key of [
          "reentry_access_trial",
          "reentry_access_pro",
          "reentry_access_elite",
          "reentry_access_admin",
          "mentor_note_access_trial",
          "mentor_note_access_pro",
          "mentor_note_access_elite",
          "mentor_note_access_admin",
        ] as const) {
          if (typeof body[key] === "boolean") update[key] = body[key];
        }
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin
          .from("app_settings")
          .update(update)
          .eq("id", "default")
          .select("*")
          .maybeSingle();
        if (error && isMissingSchema(error)) {
          return new Response(
            "Supabase setup is incomplete: run the app_settings migration before saving trial settings.",
            { status: 503 },
          );
        }
        if (error) return new Response(error.message, { status: 500 });

        const auditMetadata = { ...update } as unknown as Json;
        await supabaseAdmin.from("user_activity").insert({
          actor_user_id: auth.userId,
          action: "update_trial_settings",
          metadata: auditMetadata,
        });

        return Response.json({ settings: data });
      },

      DELETE: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const params = new URL(request.url).searchParams;
        const { id } = (await request.json().catch(() => ({}))) as { id?: string };
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        const supabaseAdmin = _saRaw as any;
        if (params.get("announcements-admin") === "1") {
          const { error } = await supabaseAdmin.from("announcements").delete().eq("id", id);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true });
        }
        if (params.get("brokers-admin") === "1") {
          const { error } = await supabaseAdmin.from("recommended_brokers").delete().eq("id", id);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true });
        }
        if (params.get("news") !== "1") return new Response("Not found", { status: 404 });
        const { error } = await supabaseAdmin.from("market_news").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
