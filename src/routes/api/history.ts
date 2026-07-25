import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

const ALLOWED_CURRENCIES = new Set(["USD", "ZAR", "EUR", "GBP", "NGN"]);
const ALLOWED_OUTCOMES = new Set(["win", "loss", "open", "breakeven"]);

export const Route = createFileRoute("/api/history")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          ({ userId } = await authenticate(request));
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;

        const { data: roles } = await supabaseAdmin
          .from("user_roles")
          .select("role")
          .eq("user_id", userId);
        const isAdmin = (roles ?? []).some(
          (r: { role: string }) => r.role === "admin" || r.role === "super_admin",
        );


        let q = supabaseAdmin
          .from("analyses")
          .select(
            "id, pair, verdict, confidence, confidence_score, matched_strategy_id, image_count, created_at, result_json, user_id, mode, outcome, pnl_amount, pnl_currency, journal_notes, parent_analysis_id, analysis_kind",
          )
          .order("created_at", { ascending: false })
          .limit(200);
        if (!isAdmin) q = q.eq("user_id", userId);
        const { data, error } = await q;
        if (error) return new Response(error.message, { status: 500 });
        // Strip internal strategy name for non-admins from result_json
        if (!isAdmin) {
          for (const row of data ?? []) {
            if (row.result_json && typeof row.result_json === "object") {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const r = row.result_json as any;
              if ("matched_strategy_name" in r) r.matched_strategy_name = null;
              if ("matched_strategy_id" in r) r.matched_strategy_id = null;
            }
          }
        }
        return Response.json({ analyses: data });
      },
      PATCH: async ({ request }) => {
        let userId: string;
        try {
          ({ userId } = await authenticate(request));
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object" || !body.id) {
          return new Response("id required", { status: 400 });
        }
        const update: {
          outcome?: string | null;
          pnl_amount?: number | null;
          pnl_currency?: string | null;
          journal_notes?: string | null;
        } = {};
        if ("outcome" in body) {
          if (body.outcome === null) update.outcome = null;
          else if (typeof body.outcome === "string" && ALLOWED_OUTCOMES.has(body.outcome)) {
            update.outcome = body.outcome;
          } else return new Response("invalid outcome", { status: 400 });
        }
        if ("pnl_amount" in body) {
          if (body.pnl_amount === null || body.pnl_amount === "") update.pnl_amount = null;
          else {
            const n = Number(body.pnl_amount);
            if (!Number.isFinite(n)) return new Response("invalid pnl_amount", { status: 400 });
            update.pnl_amount = n;
          }
        }
        if ("pnl_currency" in body) {
          if (body.pnl_currency === null || body.pnl_currency === "") update.pnl_currency = null;
          else if (typeof body.pnl_currency === "string" && ALLOWED_CURRENCIES.has(body.pnl_currency)) {
            update.pnl_currency = body.pnl_currency;
          } else return new Response("invalid pnl_currency", { status: 400 });
        }
        if ("journal_notes" in body) {
          update.journal_notes = typeof body.journal_notes === "string"
            ? body.journal_notes.slice(0, 4000)
            : null;
        }
        if (Object.keys(update).length === 0) return new Response("no fields", { status: 400 });
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const { error } = await supabaseAdmin
          .from("analyses")
          .update(update)
          .eq("id", body.id)
          .eq("user_id", userId);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
      DELETE: async ({ request }) => {
        let userId: string;
        try {
          ({ userId } = await authenticate(request));
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const url = new URL(request.url);
        const id = url.searchParams.get("id");
        const all = url.searchParams.get("all");
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        if (all === "1") {
          const { error } = await supabaseAdmin.from("analyses").delete().eq("user_id", userId);
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true });
        }
        if (!id) return new Response("id required", { status: 400 });
        const { error } = await supabaseAdmin
          .from("analyses")
          .delete()
          .eq("id", id)
          .eq("user_id", userId);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
