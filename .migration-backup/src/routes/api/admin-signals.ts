import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

const ORDER_TYPES = new Set(["buy", "sell", "buy_limit", "sell_limit", "buy_stop", "sell_stop"]);

const UPDATE_KINDS = new Set([
  "break_even",
  "partial_close",
  "tp1_hit",
  "tp2_hit",
  "tp3_hit",
  "sl_hit",
  "closed",
  "re_entry",
  "note",
]);

const AUDIENCES = new Set(["free_trial", "scanner", "signals", "pro", "elite"]);

type SignalBody = {
  pair?: string;
  order_type?: string;
  entry?: string;
  stop_loss?: string;
  tp1?: string;
  tp2?: string;
  tp3?: string;
  risk_note?: string;
  confidence?: number;
  notes?: string;
  chart_url?: string;
  status?: string;
  audiences?: string[];
};

function clean(body: SignalBody) {
  const pair = (body.pair ?? "").trim().toUpperCase();
  if (!pair) return new Response("Pair is required", { status: 400 });
  const orderType = (body.order_type ?? "buy").trim().toLowerCase();
  if (!ORDER_TYPES.has(orderType)) return new Response("Invalid order type", { status: 400 });
  const audiences = (body.audiences ?? []).filter((item) => AUDIENCES.has(item));
  const text = (value?: string) => {
    const trimmed = (value ?? "").trim();
    return trimmed ? trimmed : null;
  };
  return {
    pair,
    order_type: orderType,
    entry: text(body.entry),
    stop_loss: text(body.stop_loss),
    tp1: text(body.tp1),
    tp2: text(body.tp2),
    tp3: text(body.tp3),
    risk_note: text(body.risk_note),
    notes: text(body.notes),
    chart_url: text(body.chart_url),
    confidence:
      typeof body.confidence === "number" && Number.isFinite(body.confidence)
        ? Math.max(0, Math.min(100, Math.round(body.confidence)))
        : null,
    audiences: audiences.length ? audiences : ["signals", "pro", "elite"],
  };
}

async function admin(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
  const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { auth, db: raw as any };
}

export const Route = createFileRoute("/api/admin-signals")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let db;
        try {
          ({ db } = await admin(request));
        } catch (e) {
          return toErrorResponse(e, "admin-signals");
        }
        const { data: signals, error } = await db
          .from("signals")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) return new Response(error.message, { status: 500 });
        const ids = (signals ?? []).map((row: { id: string }) => row.id);
        let updates: unknown[] = [];
        if (ids.length) {
          const { data } = await db
            .from("signal_updates")
            .select("*")
            .in("signal_id", ids)
            .order("created_at", { ascending: false });
          updates = data ?? [];
        }
        return Response.json({ signals: signals ?? [], updates });
      },

      POST: async ({ request }) => {
        let db;
        let auth;
        try {
          ({ db, auth } = await admin(request));
        } catch (e) {
          return toErrorResponse(e, "admin-signals");
        }
        const body = (await request.json().catch(() => null)) as
          | (SignalBody & {
              action?: string;
              signal_id?: string;
              kind?: string;
              message?: string;
              images?: Array<{ dataUrl: string; mime?: string }>;
              tradingMode?: "auto" | "scalping" | "day" | "swing";
            })
          | null;
        if (!body) return new Response("Invalid body", { status: 400 });

        // AI-ASSISTED SIGNAL DRAFTING (CHART)
        if (body.action === "analyze") {
          try {
            const { runChartScan, resultToSignalDraft, ScanEngineError } = await import(
              "@/lib/scan-engine.server"
            );
            try {
              const result = await runChartScan({
                userId: auth.userId,
                images: body.images ?? [],
                tradingMode: body.tradingMode ?? "auto",
              });
              return Response.json({ draft: resultToSignalDraft(result), result });
            } catch (engineError) {
              if (engineError instanceof ScanEngineError)
                return new Response(engineError.message, { status: engineError.status });
              throw engineError;
            }
          } catch (e) {
            return toErrorResponse(e, "admin-signals analyze");
          }
        }

        // AI-ASSISTED SIGNAL DRAFTING (TEXT PASTE)
        if (body.action === "analyze-text") {
          try {
            const { runTextScan, resultToSignalDraft, ScanEngineError } = await import(
              "@/lib/scan-engine.server"
            );
            try {
              const result = await runTextScan({
                userId: auth.userId,
                text: body.message || "",
              });
              return Response.json({ draft: resultToSignalDraft(result), result });
            } catch (engineError) {
              if (engineError instanceof ScanEngineError)
                return new Response(engineError.message, { status: engineError.status });
              throw engineError;
            }
          } catch (e) {
            return toErrorResponse(e, "admin-signals analyze-text");
          }
        }

        if (body.action === "add-update") {
          const kind = (body.kind ?? "note").toLowerCase();
          if (!body.signal_id || !UPDATE_KINDS.has(kind))
            return new Response("Invalid update", { status: 400 });
          const { data, error } = await db
            .from("signal_updates")
            .insert({
              signal_id: body.signal_id,
              kind,
              message: (body.message ?? "").trim() || null,
              created_by: auth.userId,
            })
            .select("*")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          const closing: Record<string, string> = {
            sl_hit: "closed",
            closed: "closed",
            tp3_hit: "closed",
          };
          if (closing[kind])
            await db.from("signals").update({ status: closing[kind] }).eq("id", body.signal_id);
          return Response.json({ update: data }, { status: 201 });
        }

        const payload = clean(body);
        if (payload instanceof Response) return payload;
        const status = body.status === "published" ? "published" : "draft";
        const { data, error } = await db
          .from("signals")
          .insert({
            ...payload,
            status,
            published_at: status === "published" ? new Date().toISOString() : null,
            created_by: auth.userId,
          })
          .select("*")
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ signal: data }, { status: 201 });
      },

      PATCH: async ({ request }) => {
        let db;
        try {
          ({ db } = await admin(request));
        } catch (e) {
          return toErrorResponse(e, "admin-signals");
        }
        const id = new URL(request.url).searchParams.get("id");
        if (!id) return new Response("id required", { status: 400 });
        const body = (await request.json().catch(() => null)) as
          (SignalBody & { action?: string }) | null;
        if (!body) return new Response("Invalid body", { status: 400 });

        if (body.action === "publish" || body.action === "unpublish") {
          const publishing = body.action === "publish";
          const { data, error } = await db
            .from("signals")
            .update({
              status: publishing ? "published" : "draft",
              published_at: publishing ? new Date().toISOString() : null,
            })
            .eq("id", id)
            .select("*")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ signal: data });
        }

        const payload = clean(body);
        if (payload instanceof Response) return payload;
        const { data, error } = await db
          .from("signals")
          .update(payload)
          .eq("id", id)
          .select("*")
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ signal: data });
      },

      DELETE: async ({ request }) => {
        let db;
        try {
          ({ db } = await admin(request));
        } catch (e) {
          return toErrorResponse(e, "admin-signals");
        }
        const id = new URL(request.url).searchParams.get("id");
        if (!id) return new Response("id required", { status: 400 });
        const { error } = await db.from("signals").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
