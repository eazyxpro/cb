import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createLovableGateway, CHAT_MODEL } from "@/lib/ai-gateway.server";
import { SYSTEM_PROMPT, buildStrategyCorpus } from "@/lib/analyzer-prompt.server";
import { STRATEGY_LIBRARY } from "@/lib/strategy-library.server";
import { authenticate, requireApproved } from "@/lib/server-auth.server";

interface AnalyzeBody {
  images: Array<{ dataUrl: string; mime?: string }>;
  tradingMode?: "auto" | "scalping" | "day" | "swing";
  priorAnalysisId?: string | null;
}


export const Route = createFileRoute("/api/analyze")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          await requireApproved(auth);
          userId = auth.userId;
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }

        const body = (await request.json()) as AnalyzeBody;
        if (!body?.images?.length) return new Response("images required", { status: 400 });
        if (body.images.length > 10) return new Response("max 10 images", { status: 400 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");


        const { data: strategies, error: sErr } = await supabaseAdmin
          .from("strategies")
          .select("id, name, category, description, strategy_documents(kind, title, extracted_text)")
          .eq("enabled", true);
        if (sErr) return new Response(sErr.message, { status: 500 });

        type Row = {
          id: string;
          name: string;
          category: string | null;
          description: string | null;
          strategy_documents: Array<{ kind: string; title: string; extracted_text: string | null }>;
        };
        const shaped = (strategies as Row[] | null ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          description: s.description,
          docs: s.strategy_documents ?? [],
        }));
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

        const tradingMode = body.tradingMode ?? "auto";
        const modeInstruction = tradingMode === "auto"
          ? `AUTO-DETECT the trading mode from the timeframe you read off the chart (M1/M5 => scalping, M15/M30/H1 => day, H4/D1/W1/MN => swing). Never use "intraday".`
          : `The user has locked trading mode to "${tradingMode.toUpperCase()}" — bias analysis to setups suitable for it. Never use "intraday". The "trading_mode" field must equal "${tradingMode}".`;

        // Optional prior-analysis context (for re-entries / progress tracking)
        let priorBlock = "";
        if (body.priorAnalysisId) {
          const { data: prior } = await supabaseAdmin
            .from("analyses")
            .select("id, pair, verdict, confidence, result_json, created_at")
            .eq("id", body.priorAnalysisId)
            .eq("user_id", userId)
            .maybeSingle();
          if (prior) {
            priorBlock = `\n\nPRIOR ANALYSIS (do NOT stack a new entry on top of this if the setup is still valid — track its progress instead):\n${JSON.stringify({
              at: prior.created_at,
              pair: prior.pair,
              verdict: prior.verdict,
              confidence: prior.confidence,
              result: prior.result_json,
            }).slice(0, 12000)}`;
          }
        }

        const userText = `You will receive ${body.images.length} chart screenshot(s). Auto-detect the pair/symbol and timeframe from each image.\n\n${modeInstruction}\n\nSTRATEGY DOCUMENTS (your ONLY trading knowledge — each strategy below is independent, identified by its human-readable name and UUID):\n${corpus}${priorBlock}\n\nRemember the CONFLUENCE POLICY: 3+ confluences = tradable directional signal. Missing confluences never invalidate. Confidence scores must vary — never anchor at 75. NEVER leak strategy names or PDF filenames to end users. Return the required JSON only.`;



        const userContent: Array<Record<string, unknown>> = [{ type: "text", text: userText }];
        for (const img of body.images) {
          userContent.push({ type: "image", image: img.dataUrl });
        }

        const gateway = createLovableGateway();
        let raw = "";
        try {
          const { text } = await generateText({
            model: gateway(CHAT_MODEL),
            system: SYSTEM_PROMPT,
            messages: [
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              { role: "user", content: userContent as any },
            ],
          });
          raw = text;
        } catch (e) {
          const err = e as { statusCode?: number; message?: string };
          if (err.statusCode === 429)
            return new Response("Rate limit. Please retry shortly.", { status: 429 });
          if (err.statusCode === 402)
            return new Response("AI credits exhausted. Add credits to your workspace.", {
              status: 402,
            });
          console.error("analyze error", e);
          return new Response(err.message || "AI error", { status: 500 });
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
            return Response.json({
              error: "AI returned an unparseable response.",
              raw,
            }, { status: 502 });
          }
          parsed = JSON.parse(match[0]);
        }

        const verdict = (parsed.verdict as string) || "NO_STRATEGY_MATCH";
        const confidence = (parsed.confidence as string) || "very_low";
        const confidenceScore =
          typeof parsed.confidence_score === "number" ? (parsed.confidence_score as number) : null;
        const matchedStrategyId = (parsed.matched_strategy_id as string) || null;
        const detectedPair = (parsed.pair as string) || null;

        const finalMode = (parsed.trading_mode as string) || (tradingMode === "auto" ? "day" : tradingMode);
        await supabaseAdmin.from("analyses").insert({
          user_id: userId,
          pair: detectedPair,
          image_count: body.images.length,
          result_json: parsed as unknown as never,
          verdict,
          confidence,
          confidence_score: confidenceScore,
          matched_strategy_id: matchedStrategyId,
          mode: finalMode,
        });

        return Response.json({ result: parsed });
      },
    },
  },
});
