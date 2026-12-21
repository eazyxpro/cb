import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

const STATUS = new Set(["tp1_hit", "tp2_hit", "tp3_hit", "sl_hit", "closed", "still_running", "published", "draft"]);

function signalText(signal: Record<string, unknown>) {
  const lines: string[] = [];
  const add = (label: string, key: string) => {
    const value = signal[key];
    if (value != null && String(value).trim()) lines.push(`${label}: ${value}`);
  };
  add("Pair", "pair");
  add("Order", "order_type");
  add("Entry", "entry");
  add("Stop loss", "stop_loss");
  add("TP1", "tp1");
  add("TP2", "tp2");
  add("TP3", "tp3");
  add("Risk note", "risk_note");
  if (signal.confidence != null) lines.push(`Confidence: ${signal.confidence}%`);
  add("Notes", "notes");
  return lines.join("\n");
}

export const Route = createFileRoute("/api/signals")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return toErrorResponse(e, "signals");
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin
          .from("signals")
          .select("*, signal_updates(*)")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) return new Response(error.message, { status: 500 });
        const signals = (data ?? []) as Array<Record<string, any>>;
        const wins = signals.filter((s) => ["tp1_hit", "tp2_hit", "tp3_hit"].includes(s.status)).length;
        const losses = signals.filter((s) => s.status === "sl_hit" || s.status === "closed").length;
        const avgConfidence = signals.length
          ? Math.round(signals.reduce((sum, s) => sum + (Number(s.confidence) || 0), 0) / signals.length)
          : 0;
        return Response.json({
          signals,
          stats: {
            total: signals.length,
            winRate: wins + losses ? Math.round((wins / (wins + losses)) * 100) : 0,
            avgConfidence,
            tp1: signals.filter((s) => s.status === "tp1_hit").length,
            tp2: signals.filter((s) => s.status === "tp2_hit").length,
            fullTargets: signals.filter((s) => s.status === "tp3_hit").length,
            stopLosses: losses,
          },
        });
      },
      POST: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return toErrorResponse(e, "signals");
        }
        const body = (await request.json().catch(() => null)) as null | {
          analysisId?: string;
          signal?: Record<string, unknown>;
        };
        if (!body?.analysisId && !body?.signal)
          return new Response("analysisId or signal required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let signal: Record<string, unknown> = body.signal ?? {};
        if (body.analysisId) {
          const { data: analysis, error } = await supabaseAdmin
            .from("analyses")
            .select("id, pair, verdict, confidence_score, result_json")
            .eq("id", body.analysisId)
            .single();
          if (error) return new Response(error.message, { status: 500 });
          const r = (analysis.result_json && typeof analysis.result_json === "object" ? analysis.result_json : {}) as Record<string, unknown>;
          const targets = Array.isArray(r.targets) ? r.targets : Array.isArray(r.tp) ? r.tp : [];
          const entry = r.entry && typeof r.entry === "object" ? (r.entry as Record<string, unknown>) : {};
          signal = {
            analysis_id: analysis.id,
            pair: analysis.pair || r.pair || r.symbol || "UNKNOWN",
            order_type: String(r.direction || r.bias || analysis.verdict || "buy").toLowerCase().replace(/\s+/g, "_"),
            entry: entry.entry || entry.entry_zone || entry.entry_price_or_zone || r.entry || r.entry_zone || null,
            stop_loss: entry.stop_loss || entry.sl || r.stop_loss || r.sl || null,
            tp1: entry.tp1 || entry.take_profit_1 || r.tp1 || targets[0] || null,
            tp2: entry.tp2 || entry.take_profit_2 || r.tp2 || targets[1] || null,
            tp3: entry.tp3 || entry.take_profit_3 || r.tp3 || targets[2] || null,
            risk_note: entry.risk_note || r.risk_note || null,
            confidence: Number(analysis.confidence_score || r.confidence_score || r.confidence || 0),
            notes: r.reasoning || r.why_this_strategy || null,
            status: "published",
            audiences: ["signals", "pro", "elite"],
          };
        }
        if (!signal.pair || !String(signal.pair).trim()) {
          return new Response("pair is required", { status: 400 });
        }
        const { data, error } = await supabaseAdmin
          .from("signals")
          .insert({
            ...(signal as any),
            published_at: signal.status === "published" ? new Date().toISOString() : null,
            created_by: auth.userId,
          })
          .select("*")
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true, signal: data });

      },
      PATCH: async ({ request }) => {
        let auth;
        try {
          auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return toErrorResponse(e, "signals");
        }
        const body = (await request.json().catch(() => null)) as null | {
          id?: string;
          status?: string;
        };
        if (!body?.id || !body.status || !STATUS.has(body.status))
          return new Response("valid id and status required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: signal, error: loadError } = await supabaseAdmin
          .from("signals")
          .select("*")
          .eq("id", body.id)
          .single();
        if (loadError) return new Response(loadError.message, { status: 500 });
        const { error } = await supabaseAdmin
          .from("signals")
          .update({ status: body.status, updated_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return new Response(error.message, { status: 500 });
        await supabaseAdmin.from("signal_updates").insert({
          signal_id: body.id,
          kind: body.status,
          message: signalText(signal),
          created_by: auth.userId,
        });
        return Response.json({ ok: true });
      },
      DELETE: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return toErrorResponse(e, "signals");
        }
        const id = new URL(request.url).searchParams.get("id");
        if (!id) return new Response("id required", { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { error } = await supabaseAdmin.from("signals").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
