import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { AnalyzeChart, AiUnavailableError } from "@/lib/ai-providers.server";
import { SYSTEM_PROMPT, buildStrategyCorpus } from "@/lib/analyzer-prompt.server";
import { STRATEGY_LIBRARY } from "@/lib/strategy-library.server";
import { authenticate } from "@/lib/server-auth.server";
import { normalizeResult, runChartScan, ScanEngineError } from "@/lib/scan-engine.server";
import {
  checkAndConsumeScanAllowance,
  commitBonusScanUsage,
  recordDeviceSignal,
} from "@/lib/scan-limits.server";

interface AnalyzeBody {
  images: Array<{ dataUrl: string; mime?: string }>;
  tradingMode?: "auto" | "scalping" | "day" | "swing";
  priorAnalysisId?: string | null;
  selectedStrategyId?: string | null;
  traderThesis?: string | null;
}

async function sha256Hex(input: string) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function isUuid(value: string | null) {
  return (
    !!value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

// Verdict/result normalization is shared with the central scan engine so the
// member scanner and admin signal publishing can never drift apart.


export const Route = createFileRoute("/api/analyze")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await authenticate(request);
        } catch (error) {
          return error instanceof Response
            ? error
            : new Response("Unable to authenticate request", { status: 500 });
        }
        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        const { data, error } = await supabaseAdmin
          .from("strategies")
          .select("id, name, category, description")
          .eq("enabled", true)
          .order("name");
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ strategies: data ?? [] });
      },
      POST: async ({ request }) => {
        // PIN-based access — no login, no scan limits, no DB writes.
        // The homepage scanner sends x-rfg-pin after the user enters the PIN.
        if (request.headers.get("x-rfg-pin") === "0401105261085") {
          const body = (await request.json()) as AnalyzeBody;
          if (!body?.images?.length) return new Response("images required", { status: 400 });
          if (body.images.length > 10) return new Response("max 10 images", { status: 400 });

          try {
            const result = await runChartScan({
              userId: "pin-guest",
              images: body.images,
              tradingMode: body.tradingMode ?? "auto",
              extraInstruction: body.traderThesis || undefined,
            });
            return Response.json({ result, analysisId: null, reused: false });
          } catch (e) {
            if (e instanceof AiUnavailableError) {
              console.error("[analyze] pin-guest AI failure", e.message, e.attempts);
              return new Response(
                "The scanner could not connect to the analysis engine. Check that an AI provider API key is set in the environment.",
                { status: e.status >= 400 && e.status < 600 ? e.status : 503 },
              );
            }
            if (e instanceof ScanEngineError) {
              console.error("[analyze] pin-guest engine error", e.message);
              return new Response(e.message, { status: e.status });
            }
            console.error("[analyze] pin-guest unexpected error", e);
            return new Response(
              "The scanner hit an unexpected error. Please try again.",
              { status: 500 },
            );
          }
        }

        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (e) {
          return toErrorResponse(e, "analyze");
        }

        // Server-side scan-limit enforcement. The frontend never decides this —
        // it only reflects what this check returns. See scan-limits.server.ts
        // for exactly how the limit is derived (trial window, plan, unlimited
        // flag, admin bypass, gifted bonus scans).
        const allowance = await checkAndConsumeScanAllowance(userId, { reserve: false });

        const fingerprint = request.headers.get("x-rfg-device-fp") ?? "";
        const forwardedFor = request.headers.get("x-forwarded-for");
        const ip = forwardedFor ? (forwardedFor.split(",")[0]?.trim() ?? null) : null;
        if (fingerprint) {
          void recordDeviceSignal(userId, fingerprint, ip, request.headers.get("user-agent"));
        }

        if (!allowance.allowed) {
          return Response.json(
            {
              error: "Daily scan limit reached.",
              code: allowance.reason ?? "SCAN_LIMIT_REACHED",
              limit: allowance.limit,
              used: allowance.used,
              plan_code: allowance.planCode,
              trial_day: allowance.trialDay ?? null,
              trial_days: allowance.trialDays ?? null,
            },
            { status: 403 },
          );
        }

        const body = (await request.json()) as AnalyzeBody;
        if (!body?.images?.length) return new Response("images required", { status: 400 });
        if (body.images.length > 10) return new Response("max 10 images", { status: 400 });

        const tradingMode = body.tradingMode ?? "auto";
        const requestedParentAnalysisId = body.priorAnalysisId ?? null;
        const selectedStrategyId = isUuid(body.selectedStrategyId ?? null)
          ? (body.selectedStrategyId ?? null)
          : null;
        const traderThesis =
          typeof body.traderThesis === "string" ? body.traderThesis.trim().slice(0, 1200) : "";
        let parentAnalysisId = requestedParentAnalysisId;
        let reentryUnavailable = false;
        const imageFingerprints = await Promise.all(
          body.images.map((img) => sha256Hex(`${img.mime ?? "image"}:${img.dataUrl}`)),
        );

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        const { data: appSettings } = await supabaseAdmin
          .from("app_settings")
          .select(
            "trial_picture_limit_daily, reentry_access_trial, reentry_access_pro, reentry_access_elite, reentry_access_admin",
          )
          .eq("id", "default")
          .maybeSingle();

        if (allowance.planCode === "free_trial") {
          const pictureLimit =
            (appSettings?.trial_picture_limit_daily as number | null | undefined) ?? 1;
          if (pictureLimit != null) {
            const start = new Date();
            const startOfTodayUtc = new Date(
              Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()),
            ).toISOString();
            const { data: todayRows } = await supabaseAdmin
              .from("analyses")
              .select("image_count")
              .eq("user_id", userId)
              .gte("created_at", startOfTodayUtc);
            const usedPictures = (
              (todayRows ?? []) as Array<{ image_count: number | null }>
            ).reduce((sum, row) => sum + (Number(row.image_count) || 0), 0);
            if (usedPictures + body.images.length > pictureLimit) {
              return Response.json(
                {
                  error: `Daily picture upload limit reached. You can analyze ${pictureLimit} chart image${pictureLimit === 1 ? "" : "s"} per day on trial.`,
                  code: "PICTURE_LIMIT",
                  limit: pictureLimit,
                  used: usedPictures,
                },
                { status: 403 },
              );
            }
          }
        }

        if (parentAnalysisId) {
          const { data: profile, error: profileError } = await supabaseAdmin
            .from("profiles")
            .select("plan_code, subscription_status")
            .eq("id", userId)
            .maybeSingle();
          if (profileError) return new Response(profileError.message, { status: 500 });
          const plan =
            allowance.planCode === "admin"
              ? "admin"
              : ((profile?.plan_code as string | undefined) ?? allowance.planCode);
          const active =
            profile?.subscription_status === "active" ||
            profile?.subscription_status === "cancel_at_period_end" ||
            plan === "admin";
          const allowed =
            (plan === "admin" && appSettings?.reentry_access_admin !== false) ||
            (plan === "elite" && active && appSettings?.reentry_access_elite !== false) ||
            (plan === "pro" && active && appSettings?.reentry_access_pro === true) ||
            (plan === "free_trial" && appSettings?.reentry_access_trial === true);
          if (!allowed) {
            parentAnalysisId = null;
            reentryUnavailable = true;
          }
        }
        const analysisKind = parentAnalysisId ? "re_entry" : "initial";
        const requestHash = await sha256Hex(
          JSON.stringify({
            tradingMode,
            parentAnalysisId,
            selectedStrategyId,
            traderThesis,
            imageFingerprints: [...imageFingerprints].sort(),
          }),
        );

        const { data: cached, error: cacheErr } = await supabaseAdmin
          .from("analyses")
          .select("id, result_json")
          .eq("user_id", userId)
          .eq("request_hash", requestHash)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (cacheErr) return new Response(cacheErr.message, { status: 500 });
        if (cached?.result_json) {
          const cachedResult = normalizeResult(cached.result_json as Record<string, unknown>);
          return Response.json({ result: cachedResult, analysisId: cached.id, reused: true });
        }

        const { data: strategies, error: sErr } = await supabaseAdmin
          .from("strategies")
          .select(
            "id, name, category, description, strategy_documents(kind, title, extracted_text)",
          )
          .eq("enabled", true);
        if (sErr) return new Response(sErr.message, { status: 500 });

        type Row = {
          id: string;
          name: string;
          category: string | null;
          description: string | null;
          strategy_documents: Array<{ kind: string; title: string; extracted_text: string | null }>;
        };
        const shaped = ((strategies as Row[] | null) ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          description: s.description,
          docs: s.strategy_documents ?? [],
        }));
        const selectedStrategy = selectedStrategyId
          ? (shaped.find((strategy) => strategy.id === selectedStrategyId) ?? null)
          : null;
        if (selectedStrategyId && !selectedStrategy)
          return new Response("The selected strategy is unavailable", { status: 400 });
        // Merge bundled strategy library (from uploaded PDFs) — these are always available.
        for (const lib of STRATEGY_LIBRARY) {
          shaped.push({
            id: `lib:${lib.source}`,
            name: lib.name,
            category: "library",
            description: `Source: ${lib.source}`,
            docs: [{ kind: "pdf", title: lib.source, extracted_text: lib.content }],
          });
        }
        const corpus = buildStrategyCorpus(shaped);

        const modeInstruction =
          tradingMode === "auto"
            ? `AUTO-DETECT the trading mode from the timeframe you read off the chart (M1/M5 => scalping, M15/M30/H1 => day, H4/D1/W1/MN => swing). Never use "intraday".`
            : `The user has locked trading mode to "${tradingMode.toUpperCase()}" — bias analysis to setups suitable for it. Never use "intraday". The "trading_mode" field must equal "${tradingMode}".`;

        // Optional prior-analysis context (for re-entries / progress tracking)
        let priorBlock = "";
        if (parentAnalysisId) {
          const { data: prior } = await supabaseAdmin
            .from("analyses")
            .select("id, pair, verdict, confidence, result_json, created_at")
            .eq("id", parentAnalysisId)
            .eq("user_id", userId)
            .maybeSingle();
          if (prior) {
            priorBlock = `\n\nPRIOR ANALYSIS (do NOT stack a new entry on top of this if the setup is still valid — track its progress instead):\n${JSON.stringify(
              {
                at: prior.created_at,
                pair: prior.pair,
                verdict: prior.verdict,
                confidence: prior.confidence,
                result: prior.result_json,
              },
            ).slice(0, 12000)}`;
          } else return new Response("The original analysis could not be found", { status: 404 });
        }

        const traderContext = traderThesis
          ? `\n\nTRADER'S HYPOTHESIS (unverified): ${traderThesis}\nTreat this as a claim to test, not evidence. Compare what the trader believes, what the selected or matching strategy requires, and what the raw chart actually confirms. Never agree merely because the trader suggested a direction.`
          : "";
        const strategyPreference = selectedStrategy
          ? `\n\nUSER-SELECTED STRATEGY (unverified preference): ${selectedStrategy.name} (id: ${selectedStrategy.id}). Evaluate it rigorously alongside every enabled strategy. If its required confirmations are absent or another strategy contradicts it, say so and do not force a trade.`
          : "";
        const workflowInstruction = parentAnalysisId
          ? "THIS IS A RE-ENTRY SCAN. Generate a fresh continuation trade from the NEW screenshot. Never reuse the original entry. Use break_even_level instead of stop_loss for the new trade."
          : "THIS IS AN INITIAL SCAN. Include a break_even_area telling the trader when Trade 1 should be protected and when to return for Re-entry.";
        const userText = `${workflowInstruction}

You will receive ${body.images.length} chart screenshot(s). Before evaluating any strategy, inspect the raw charts for trend, market structure, BOS/CHoCH, liquidity, support/resistance, visible indicators, drawings, labels, arrows, zones, and every annotation already on the chart. Annotations are analyst claims, not proof: record and validate them against price action. Auto-detect the pair/symbol and timeframe from each image.\n\n${modeInstruction}\n\nSTRATEGY DOCUMENTS (your ONLY trading knowledge — each strategy below is independent, identified by its human-readable name and UUID):\n${corpus}${strategyPreference}${traderContext}${priorBlock}\n\nRemember the CONFLUENCE POLICY: 5+ confluences plus multi-strategy directional agreement = straight BUY_NOW/SELL_NOW/BUY_LIMIT/SELL_LIMIT/BUY_STOP/SELL_STOP. Missing minor confirmations never delay a valid scalping/day signal. For market entries, use BUY_NOW or SELL_NOW, never plain BUY or plain SELL. Use WAIT only when direction genuinely cannot be decided from the uploaded structure. Keep the same exact judgment for the same screenshots. Confidence scores must vary — never anchor at 75. NEVER leak strategy names or PDF filenames to end users. Return the required JSON only.`;

        const userContent: Array<Record<string, unknown>> = [{ type: "text", text: userText }];
        for (const img of body.images) {
          userContent.push({
            type: "file",
            data: img.dataUrl,
            mediaType: img.mime || "image/png",
          });
        }

        let raw = "";
        try {
          const { text } = await AnalyzeChart({
            userId,
            system: SYSTEM_PROMPT,
            temperature: 0,
            messages: [
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              { role: "user", content: userContent as any },
            ],
            maxOutputTokens: 3500,
          });
          raw = text;
        } catch (e) {
          if (e instanceof AiUnavailableError) {
            console.error("analyze AI provider failure", e.message, e.attempts);
            return new Response(
              "The scanner could not connect to the analysis engine right now. Contact support with a screenshot of this issue so we can fix it.",
              {
                status: e.status >= 400 && e.status < 600 ? e.status : 503,
              },
            );
          }
          const err = e as {
            statusCode?: number;
            message?: string;
            lastError?: { statusCode?: number; responseBody?: string };
          };
          const statusCode = err.statusCode ?? err.lastError?.statusCode;
          const responseBody = err.lastError?.responseBody ?? "";
          if (statusCode === 429) {
            const message = responseBody.includes("prepayment credits are depleted")
              ? "The analysis engine has run out of AI credits. Contact support with a screenshot of this issue."
              : "The scanner is temporarily busy. Please try again shortly.";
            return new Response(message, { status: 429 });
          }
          if (statusCode === 402)
            return new Response(
              "The analysis engine billing is not active. Contact support with a screenshot of this issue.",
              {
                status: 402,
              },
            );
          console.error("analyze error", e);
          if (statusCode === 404) {
            return new Response(
              "The selected analysis model is unavailable right now. Contact support with a screenshot of this issue.",
              { status: 500 },
            );
          }
          if (statusCode === 400 || statusCode === 401) {
            return new Response(
              "The scanner could not verify the analysis engine. Contact support with a screenshot of this issue.",
              { status: 500 },
            );
          }
          return new Response(
            "The scanner hit an unexpected analysis error. Contact support with a screenshot of this issue.",
            { status: 500 },
          );
        }

        const cleaned = raw
          .trim()
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```$/i, "")
          .trim();
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(cleaned);
        } catch {
          const match = cleaned.match(/\{[\s\S]*\}/);
          if (!match) {
            return Response.json(
              {
                error: "AI returned an unparseable response.",
                raw,
              },
              { status: 502 },
            );
          }
          parsed = JSON.parse(match[0]);
        }
        parsed = normalizeResult(parsed);

        const verdict = (parsed.verdict as string) || "NO_STRATEGY_MATCH";
        const confidence = (parsed.confidence as string) || "very_low";
        const confidenceScore =
          typeof parsed.confidence_score === "number" ? (parsed.confidence_score as number) : null;
        const matchedStrategyId = (parsed.matched_strategy_id as string) || null;
        const dbMatchedStrategyId = isUuid(matchedStrategyId) ? matchedStrategyId : null;
        const detectedPair = (parsed.pair as string) || null;

        const finalMode =
          (parsed.trading_mode as string) || (tradingMode === "auto" ? "day" : tradingMode);
        const analysisId = crypto.randomUUID();
        void (async () => {
          const { error: insertErr } = await supabaseAdmin.from("analyses").insert({
            id: analysisId,
            user_id: userId,
            pair: detectedPair,
            image_count: body.images.length,
            result_json: parsed as unknown as never,
            verdict,
            confidence,
            confidence_score: confidenceScore,
            matched_strategy_id: dbMatchedStrategyId,
            mode: finalMode,
            request_hash: requestHash,
            image_fingerprints: imageFingerprints,
            parent_analysis_id: parentAnalysisId,
            analysis_kind: analysisKind,
          });
          if (insertErr)
            console.error("[analyze] deferred history write failed", insertErr.message);
          if (allowance.bonusEntitlementId)
            await commitBonusScanUsage(allowance.bonusEntitlementId);
        })();

        return Response.json({
          result: parsed,
          analysisId,
          reused: false,
          reentryUnavailable,
        });
      },
    },
  },
});
