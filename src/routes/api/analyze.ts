import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createLovableGateway, CHAT_MODEL } from "@/lib/ai-gateway.server";
import { SYSTEM_PROMPT, buildStrategyCorpus } from "@/lib/analyzer-prompt.server";
import { authenticate, requireApproved } from "@/lib/server-auth.server";

interface AnalyzeBody {
  images: Array<{ dataUrl: string; mime?: string }>;
  tradingMode?: "scalping" | "intraday" | "day" | "swing";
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
        const corpus = buildStrategyCorpus(shaped);

        const tradingMode = body.tradingMode ?? "scalping";
        const userText = `You will receive ${body.images.length} chart screenshot(s). Auto-detect the pair/symbol and timeframe from each image (read the ticker and timeframe labels shown on the chart). The user has NOT told you the pair or timeframe — never ask, always infer from the image.\n\nUSER TRADING MODE: ${tradingMode.toUpperCase()} — bias your analysis to setups suitable for this mode. Trading mode does NOT introduce new rules; the STRATEGY DOCUMENTS below remain the ONLY source of trading knowledge. Make sure the "trading_mode" field in your JSON output equals "${tradingMode}".\n\nSTRATEGY DOCUMENTS (your ONLY trading knowledge — grouped into RFG CORE and RFG MAFIA systems):\n${corpus}\n\nAnalyze the attached chart image(s) STRICTLY per the documents above. Follow the confluence policy: if enough rules line up to justify a trade, execute — don't stall waiting for perfect confirmation. Return the required JSON only.`;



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

        await supabaseAdmin.from("analyses").insert({
          user_id: userId,
          pair: detectedPair,
          image_count: body.images.length,
          result_json: parsed as unknown as never,
          verdict,
          confidence,
          confidence_score: confidenceScore,
          matched_strategy_id: matchedStrategyId,
          mode: tradingMode,
        });

        return Response.json({ result: parsed });
      },
    },
  },
});
