import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import {
  getTelegramConfig,
  sendTelegramMessage,
  signalText,
  signalUpdateText,
} from "@/lib/telegram.server";

const STATUS = new Set(["tp1_hit", "tp2_hit", "full_target_hit", "stop_loss_hit", "still_running"]);

function pickResultValue(result: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = result[key];
    if (value != null && String(value).trim()) return String(value);
  }
  return null;
}

function signalFromAnalysis(row: {
  id: string;
  pair: string | null;
  verdict: string;
  confidence_score: number | null;
  result_json: unknown;
}) {
  const r = (
    row.result_json && typeof row.result_json === "object" ? row.result_json : {}
  ) as Record<string, unknown>;
  const targets = Array.isArray(r.targets) ? r.targets : Array.isArray(r.tp) ? r.tp : [];
  const entry = r.entry && typeof r.entry === "object" ? (r.entry as Record<string, unknown>) : {};
  return {
    analysis_id: row.id,
    pair: row.pair || pickResultValue(r, ["pair", "symbol"]),
    timeframe: pickResultValue(r, ["timeframe", "tf"]),
    direction: pickResultValue(r, ["direction", "bias", "verdict"]) || row.verdict,
    entry_zone:
      pickResultValue(entry, ["entry_price_or_zone", "entry_zone", "entry", "entryZone"]) ||
      pickResultValue(r, ["entry_zone", "entry", "entryZone"]),
    break_even:
      pickResultValue(entry, ["break_even_level", "break_even", "breakEven"]) ||
      pickResultValue(r, ["break_even_area", "break_even", "breakEven"]),
    stop_loss:
      pickResultValue(entry, ["stop_loss", "sl", "stopLoss"]) ||
      pickResultValue(r, ["stop_loss", "sl", "stopLoss"]),
    tp1:
      pickResultValue(entry, ["take_profit_1", "tp1", "target1"]) ||
      pickResultValue(r, ["tp1", "target1"]) ||
      (targets[0] != null ? String(targets[0]) : null),
    tp2:
      pickResultValue(entry, ["take_profit_2", "tp2", "target2"]) ||
      pickResultValue(r, ["tp2", "target2"]) ||
      (targets[1] != null ? String(targets[1]) : null),
    tp3:
      pickResultValue(entry, ["take_profit_3", "tp3", "target3"]) ||
      pickResultValue(r, ["tp3", "target3"]) ||
      (targets[2] != null ? String(targets[2]) : null),
    confidence:
      typeof row.confidence_score === "number"
        ? row.confidence_score
        : Number(pickResultValue(r, ["confidence_score", "confidence"])),
    strategy: pickResultValue(r, ["strategy", "matched_strategy_name", "confluences"]),
    explanation:
      pickResultValue(entry, ["entry_reason"]) ||
      pickResultValue(r, ["reasoning", "why_this_strategy"]),
    status: "published",
  };
}

export const Route = createFileRoute("/api/signals")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        const { data, error } = await db
          .from("telegram_signals")
          .select("*")
          .order("published_at", { ascending: false })
          .limit(200);
        if (error) return new Response(error.message, { status: 500 });
        const signals = (data ?? []) as Array<Record<string, any>>;
        const wins = signals.filter((s) =>
          ["tp1_hit", "tp2_hit", "full_target_hit"].includes(s.status),
        ).length;
        const losses = signals.filter((s) => s.status === "stop_loss_hit").length;
        const avgConfidence = signals.length
          ? Math.round(
              signals.reduce((sum, s) => sum + (Number(s.confidence) || 0), 0) / signals.length,
            )
          : 0;
        return Response.json({
          signals,
          stats: {
            total: signals.length,
            winRate: wins + losses ? Math.round((wins / (wins + losses)) * 100) : 0,
            avgConfidence,
            tp1: signals.filter((s) => s.status === "tp1_hit").length,
            tp2: signals.filter((s) => s.status === "tp2_hit").length,
            fullTargets: signals.filter((s) => s.status === "full_target_hit").length,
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
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json().catch(() => null)) as null | {
          analysisId?: string;
          signal?: Record<string, unknown>;
        };
        if (!body?.analysisId && !body?.signal)
          return new Response("analysisId or signal required", { status: 400 });
        const cfg = getTelegramConfig();
        if (!cfg.configured)
          return Response.json(
            { ok: false, missing: cfg.missing, error: "Telegram not configured" },
            { status: 400 },
          );
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        let signal: Record<string, unknown> = body.signal ?? {};
        if (body.analysisId) {
          const { data: analysis, error } = await db
            .from("analyses")
            .select("id, pair, verdict, confidence_score, result_json")
            .eq("id", body.analysisId)
            .single();
          if (error) return new Response(error.message, { status: 500 });
          signal = signalFromAnalysis(analysis);
        }
        const sent = await sendTelegramMessage(cfg.channelChatId!, signalText(signal));
        const { break_even: _breakEven, explanation: _explanation, ...dbSignal } = signal;
        const { data, error } = await db
          .from("telegram_signals")
          .insert({
            ...dbSignal,
            telegram_message_id: String(sent?.message_id ?? ""),
            published_by: auth.userId,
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
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const body = (await request.json().catch(() => null)) as null | {
          id?: string;
          status?: string;
        };
        if (!body?.id || !body.status || !STATUS.has(body.status))
          return new Response("valid id and status required", { status: 400 });
        const cfg = getTelegramConfig();
        if (!cfg.configured)
          return Response.json(
            { ok: false, missing: cfg.missing, error: "Telegram not configured" },
            { status: 400 },
          );
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (table: string) => any };
        const { data: signal, error: loadError } = await db
          .from("telegram_signals")
          .select("*")
          .eq("id", body.id)
          .single();
        if (loadError) return new Response(loadError.message, { status: 500 });
        const sent = await sendTelegramMessage(
          cfg.channelChatId!,
          signalUpdateText(signal, body.status),
        );
        const { error } = await db
          .from("telegram_signals")
          .update({ status: body.status, updated_at: new Date().toISOString() })
          .eq("id", body.id);
        if (error) return new Response(error.message, { status: 500 });
        await db.from("telegram_signal_updates").insert({
          signal_id: body.id,
          status: body.status,
          telegram_message_id: String(sent?.message_id ?? ""),
          created_by: auth.userId,
        });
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
        const { error } = await db.from("telegram_signals").delete().eq("id", id);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
