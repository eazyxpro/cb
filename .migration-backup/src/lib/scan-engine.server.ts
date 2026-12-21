// CENTRAL SCAN ENGINE
//
// One brain, two doors. Both the member-facing scanner (/api/analyze) and
// admin signal publishing (/api/admin-signals action=analyze) route their
// chart analysis through this module, so a published signal is produced by
// exactly the same strategy corpus, system prompt and provider chain that a
// member's own scan uses. If the engine improves, both improve together —
// there is no second, drifting copy of the trading logic.

import { AnalyzeChart, AiUnavailableError } from "@/lib/ai-providers.server";
import { SYSTEM_PROMPT, buildStrategyCorpus } from "@/lib/analyzer-prompt.server";
import { STRATEGY_LIBRARY } from "@/lib/strategy-library.server";

export type ScanImage = { dataUrl: string; mime?: string };
export type TradingMode = "auto" | "scalping" | "day" | "swing";

export class ScanEngineError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

type StrategyRow = {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  strategy_documents: Array<{ kind: string; title: string; extracted_text: string | null }>;
};

/** Builds the full strategy corpus: enabled DB strategies + bundled PDF library. */
export async function loadStrategyCorpus(): Promise<string> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("strategies")
    .select("id, name, category, description, strategy_documents(kind, title, extracted_text)")
    .eq("enabled", true);
  if (error) throw new ScanEngineError(`Could not load strategies: ${error.message}`, 500);

  const shaped = ((data as StrategyRow[] | null) ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    description: s.description,
    docs: s.strategy_documents ?? [],
  }));
  for (const lib of STRATEGY_LIBRARY) {
    shaped.push({
      id: `lib:${lib.source}`,
      name: lib.name,
      category: "library",
      description: `Source: ${lib.source}`,
      docs: [{ kind: "pdf", title: lib.source, extracted_text: lib.content }],
    });
  }
  return buildStrategyCorpus(shaped);
}

export function normalizeVerdict(value: string) {
  if (value === "BUY") return "BUY_NOW";
  if (value === "SELL") return "SELL_NOW";
  return value;
}

export function normalizeResult(parsed: Record<string, unknown>) {
  const verdict = normalizeVerdict((parsed.verdict as string) || "NO_STRATEGY_MATCH");
  parsed.verdict = verdict;
  if (parsed.entry && typeof parsed.entry === "object") {
    const entry = parsed.entry as Record<string, unknown>;
    if (verdict.startsWith("BUY")) entry.direction = "BUY";
    if (verdict.startsWith("SELL")) entry.direction = "SELL";
  }
  return parsed;
}

/** Turns provider exceptions into a single, user-readable ScanEngineError. */
function toEngineError(e: unknown): ScanEngineError {
  if (e instanceof AiUnavailableError) {
    console.error("[scan-engine] provider failure", e.message, e.attempts);
    return new ScanEngineError(
      "The analysis engine is unreachable right now. Check the AI provider slots in AI Management.",
      e.status >= 400 && e.status < 600 ? e.status : 503,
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
    return new ScanEngineError(
      responseBody.includes("prepayment credits are depleted")
        ? "The analysis engine has run out of AI credits."
        : "The analysis engine is temporarily busy. Try again shortly.",
      429,
    );
  }
  if (statusCode === 402)
    return new ScanEngineError("The analysis engine billing is not active.", 402);
  if (statusCode === 404)
    return new ScanEngineError("The selected analysis model is unavailable right now.", 500);
  if (statusCode === 400 || statusCode === 401)
    return new ScanEngineError("The analysis engine credentials could not be verified.", 500);
  console.error("[scan-engine] unexpected error", e);
  return new ScanEngineError(
    `Unexpected analysis error: ${err.message ?? "unknown"}`,
    500,
  );
}

/** Parses the model's JSON payload, tolerating code fences and prose padding. */
export function parseEngineJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new ScanEngineError("The analysis engine returned an unreadable answer.", 502);
    return JSON.parse(match[0]) as Record<string, unknown>;
  }
}

/**
 * Runs a chart scan with the full house strategy corpus and returns the
 * normalized analysis JSON. No database writes, no scan-limit accounting —
 * the caller owns that, because a member scan and an admin signal draft have
 * very different bookkeeping.
 */
export async function runChartScan(params: {
  userId: string;
  images: ScanImage[];
  tradingMode?: TradingMode;
  extraInstruction?: string;
}): Promise<Record<string, unknown>> {
  const { userId, images } = params;
  if (!images.length) throw new ScanEngineError("At least one chart screenshot is required.", 400);
  if (images.length > 10) throw new ScanEngineError("Maximum of 10 screenshots per scan.", 400);

  const tradingMode = params.tradingMode ?? "auto";
  const corpus = await loadStrategyCorpus();

  const modeInstruction =
    tradingMode === "auto"
      ? `AUTO-DETECT the trading mode from the timeframe you read off the chart (M1/M5 => scalping, M15/M30/H1 => day, H4/D1/W1/MN => swing). Never use "intraday".`
      : `Trading mode is locked to "${tradingMode.toUpperCase()}" — bias analysis to setups suitable for it. Never use "intraday". The "trading_mode" field must equal "${tradingMode}".`;

  const userText = `${params.extraInstruction ?? "THIS IS AN INITIAL SCAN. Include a break_even_area telling the trader when Trade 1 should be protected and when to return for Re-entry."}

You will receive ${images.length} chart screenshot(s). Before evaluating any strategy, inspect the raw charts for trend, market structure, BOS/CHoCH, liquidity, support/resistance, visible indicators, drawings, labels, arrows, zones, and every annotation already on the chart. Annotations are analyst claims, not proof: record and validate them against price action. Auto-detect the pair/symbol and timeframe from each image.

${modeInstruction}

STRATEGY DOCUMENTS (your ONLY trading knowledge — each strategy below is independent, identified by its human-readable name and UUID):
${corpus}

Remember the CONFLUENCE POLICY: 5+ confluences plus multi-strategy directional agreement = straight BUY_NOW/SELL_NOW/BUY_LIMIT/SELL_LIMIT/BUY_STOP/SELL_STOP. Missing minor confirmations never delay a valid scalping/day signal. For market entries, use BUY_NOW or SELL_NOW, never plain BUY or plain SELL. Use WAIT only when direction genuinely cannot be decided from the uploaded structure. Keep the same exact judgment for the same screenshots. Confidence scores must vary — never anchor at 75. NEVER leak strategy names or PDF filenames to end users. Return the required JSON only.`;

  const userContent: Array<Record<string, unknown>> = [{ type: "text", text: userText }];
  for (const img of images) {
    userContent.push({ type: "file", data: img.dataUrl, mediaType: img.mime || "image/png" });
  }

  let raw = "";
  try {
    const { text } = await AnalyzeChart({
      userId,
      system: SYSTEM_PROMPT,
      temperature: 0,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      messages: [{ role: "user", content: userContent as any }],
      maxOutputTokens: 3500,
    });
    raw = text;
  } catch (e) {
    throw toEngineError(e);
  }

  return normalizeResult(parseEngineJson(raw));
}

/** Shape the admin signal composer pre-fills from an engine result. */
export type SignalDraft = {
  pair: string;
  order_type: string;
  entry: string;
  stop_loss: string;
  tp1: string;
  tp2: string;
  tp3: string;
  risk_note: string;
  confidence: number | null;
  notes: string;
  verdict: string;
};

const VERDICT_TO_ORDER: Record<string, string> = {
  BUY_NOW: "buy",
  SELL_NOW: "sell",
  BUY_LIMIT: "buy_limit",
  SELL_LIMIT: "sell_limit",
  BUY_STOP: "buy_stop",
  SELL_STOP: "sell_stop",
};

function str(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value.trim();
  return "";
}

/**
 * Maps an engine result into a ready-to-edit signal draft. Deliberately
 * forgiving about the AI's field names — different strategies phrase entries
 * as a single price, a zone, or two separate entries.
 */
export function resultToSignalDraft(result: Record<string, unknown>): SignalDraft {
  const verdict = normalizeVerdict(str(result.verdict) || "WAIT");
  const entry = (result.entry ?? {}) as Record<string, unknown>;
  const targets = (result.take_profits ?? result.targets ?? {}) as Record<string, unknown>;
  const tpArray = Array.isArray(result.take_profits) ? (result.take_profits as unknown[]) : null;

  const entryValue =
    str(entry.price) ||
    [str(entry.entry_1), str(entry.entry_2)].filter(Boolean).join(" / ") ||
    str(entry.zone) ||
    str(entry.level) ||
    str(result.entry_price);

  const tp = (index: number, key: string) =>
    tpArray ? str(tpArray[index]) : str(targets[key]) || str((result as Record<string, unknown>)[key]);

  const rawConfidence = result.confidence_score;
  const confidence =
    typeof rawConfidence === "number" && Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(100, Math.round(rawConfidence)))
      : null;

  const reasoning = Array.isArray(result.confluences)
    ? (result.confluences as unknown[])
        .map((item) =>
          typeof item === "string" ? item : str((item as Record<string, unknown>)?.description),
        )
        .filter(Boolean)
        .slice(0, 8)
        .map((line) => `• ${line}`)
        .join("\n")
    : str(result.summary) || str(result.explanation);

  return {
    pair: str(result.pair).toUpperCase(),
    order_type: VERDICT_TO_ORDER[verdict] ?? "buy",
    entry: entryValue,
    stop_loss: str(entry.stop_loss) || str(result.stop_loss) || str(entry.break_even_level),
    tp1: tp(0, "tp1"),
    tp2: tp(1, "tp2"),
    tp3: tp(2, "tp3"),
    risk_note: str(result.risk_note) || str(result.risk_management) || str(result.trade_grade),
    confidence,
    notes: reasoning,
    verdict,
  };
}

/** Parses a raw signal text string into a draft using the AI. */
export async function runTextScan(params: {
  userId: string;
  text: string;
}): Promise<Record<string, unknown>> {
  const { userId, text } = params;
  if (!text.trim()) throw new ScanEngineError("Signal text is required.", 400);

  const userText = `You are a signal parser. Convert the following raw trading signal text into the standard JSON format used by this system. Use your internal knowledge to map terms like "Gold" to "XAUUSD".

RAW SIGNAL TEXT:
${text}

Return the required JSON only, following the same structure as a chart scan result (pair, verdict, entry, targets, etc.).`;

  try {
    const { text: raw } = await AnalyzeChart({
      userId,
      system: SYSTEM_PROMPT,
      temperature: 0,
      messages: [{ role: "user", content: [{ type: "text", text: userText }] }],
      maxOutputTokens: 2000,
    });
    return normalizeResult(parseEngineJson(raw));
  } catch (e) {
    throw toEngineError(e);
  }
}
