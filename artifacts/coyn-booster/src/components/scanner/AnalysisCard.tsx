import { motion } from "framer-motion";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

export interface AnalysisEntry {
  direction: "BUY" | "SELL" | null;
  entry_timeframe: string | null;
  entry_price_or_zone: string | null;
  stop_loss: string | null;
  break_even_level?: string | null;
  take_profit_1: string | null;
  take_profit_2: string | null;
  take_profit_3: string | null;
  risk_area: string | null;
  entry_reason: string | null;
}

export interface WaitExplanation {
  what_is_missing: string;
  where: string;
  which_timeframe: string;
}

export interface PatternValidation {
  name?: string;
  valid?: boolean;
  complete?: boolean;
  price_inside?: boolean;
  breakout?: boolean;
  breakout_confirmed?: boolean;
  retested?: boolean;
  agrees_with_strategies?: boolean;
  tradable?: boolean;
  notes?: string;
}

export interface AnalysisResult {
  pair: string | null;
  detected_timeframe: string | null;
  trading_mode?: string | null;
  verdict: string;
  confidence: string;
  confidence_score: number | null;
  trade_grade?: "A_PLUS" | "A" | "B" | "C" | "D" | null;
  matched_strategy_name: string | null;
  matched_strategy_id: string | null;
  matched_strategy_ids?: string[] | null;
  why_this_strategy: string | null;
  detected_pattern: string | null;
  pattern_validation?: PatternValidation | null;
  candlestick_patterns?: string[] | null;
  higher_timeframe_bias: string | null;
  lower_timeframe_confirmation: string | null;
  htf_ladder?: Array<{ timeframe: string; bias: string; note?: string }> | null;
  overall_bias?: string | null;
  trend: string | null;
  market_structure: string | null;
  support: string | null;
  resistance: string | null;
  supply_zone: string | null;
  demand_zone: string | null;
  liquidity: string | null;
  visible_indicators?: string[] | null;
  visible_drawings?: string[] | null;
  visible_annotations?: string[] | null;
  mentor_assessment?: {
    trader_belief: string | null;
    strategy_requires: string[];
    chart_confirms: string[];
    missing_confirmations: string[];
    verdict: string;
  } | null;
  confirmations_found: string[] | null;
  confirmations_missing: string[] | null;
  break_even_area?: string | null;
  entry?: AnalysisEntry | null;
  wait_explanation?: WaitExplanation | null;
  invalidation_area: string | null;
  target_area: string | null;
  risk_rating: string | null;
  timeframe_notes: Array<{ timeframe: string; note: string }> | null;
  needs_more_timeframes?: boolean | null;
  requested_timeframes?: string[] | null;
  reasoning: string | null;
  warnings: string[] | null;
}

const GRADE_META: Record<string, { stars: string; label: string; tone: string }> = {
  A_PLUS: { stars: "★★★★★", label: "A+ Elite Setup", tone: "text-bull border-bull/40 bg-bull/10" },
  A: { stars: "★★★★", label: "A Setup", tone: "text-bull border-bull/30 bg-bull/5" },
  B: { stars: "★★★", label: "B Setup", tone: "text-primary border-primary/30 bg-primary/10" },
  C: { stars: "★★", label: "C Setup", tone: "text-warn border-warn/30 bg-warn/10" },
  D: { stars: "★", label: "D Setup", tone: "text-muted-foreground border-border bg-muted" },
};

function biasTone(bias: string | undefined) {
  const b = (bias || "").toLowerCase();
  if (b.includes("bull")) return "text-bull";
  if (b.includes("bear")) return "text-bear";
  if (b.includes("mixed") || b.includes("range")) return "text-warn";
  return "text-muted-foreground";
}

type Tone = "bull" | "bear" | "warn" | "muted";

const VERDICT_META: Record<string, { label: string; tone: Tone }> = {
  BUY: { label: "BUY NOW", tone: "bull" },
  SELL: { label: "SELL NOW", tone: "bear" },
  BUY_NOW: { label: "BUY NOW", tone: "bull" },
  SELL_NOW: { label: "SELL NOW", tone: "bear" },
  BUY_AFTER_RETEST: { label: "BUY AFTER RETEST", tone: "bull" },
  SELL_AFTER_RETEST: { label: "SELL AFTER RETEST", tone: "bear" },
  BUY_LIMIT: { label: "BUY LIMIT", tone: "bull" },
  SELL_LIMIT: { label: "SELL LIMIT", tone: "bear" },
  BUY_STOP: { label: "BUY STOP", tone: "bull" },
  SELL_STOP: { label: "SELL STOP", tone: "bear" },
  WAIT: { label: "WAIT FOR ENTRY", tone: "warn" },
  NO_TRADE: { label: "NO TRADE", tone: "muted" },
  INVALID_SETUP: { label: "INVALID SETUP", tone: "muted" },
  NO_STRATEGY_MATCH: { label: "NO STRATEGY MATCH", tone: "muted" },
};

const CONFIDENCE_LABELS: Record<string, string> = {
  very_high: "Very High",
  high: "High",
  medium: "Medium",
  low: "Low",
  very_low: "Very Low",
};

function toneClasses(tone: Tone) {
  switch (tone) {
    case "bull":
      return "bg-bull/15 text-bull border-bull/30";
    case "bear":
      return "bg-bear/15 text-bear border-bear/30";
    case "warn":
      return "bg-warn/15 text-warn border-warn/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function Field({
  label,
  value,
  copyable,
}: {
  label: string;
  value: string | null | undefined;
  copyable?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <div className="group">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 flex items-center gap-1.5">
        <div className="text-sm">{value}</div>
        {copyable && (
          <button
            onClick={() => {
              navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
            className="opacity-60 hover:opacity-100 transition text-[10px] rounded border px-1.5 py-0.5"
            aria-label={`Copy ${label}`}
          >
            {copied ? "✓" : "Copy"}
          </button>
        )}
      </div>
    </div>
  );
}

function EvidenceList({
  label,
  items,
  tone,
}: {
  label: string;
  items: string[] | null | undefined;
  tone: "bull" | "warn" | "muted";
}) {
  if (!items?.length) return null;
  const toneClass =
    tone === "bull" ? "text-bull" : tone === "warn" ? "text-warn" : "text-muted-foreground";
  const marker = tone === "bull" ? "✓" : tone === "warn" ? "!" : "•";
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <ul className={`mt-1.5 space-y-1 text-sm ${toneClass}`}>
        {items.map((item, index) => (
          <li key={`${item}-${index}`} className="flex gap-2">
            <span aria-hidden>{marker}</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function splitEntryLevels(value: string | null | undefined) {
  if (!value) return [];
  const numericLevels = value.match(/\d+(?:\.\d+)?/g) ?? [];
  const looksLikeRange = /(?:\s[-–—]\s|[-–—]|\bto\b|\band\b|\/)/i.test(value);
  if (looksLikeRange && numericLevels.length >= 2) return numericLevels.slice(0, 2);
  return [value];
}

function EntryLevelsField({ value }: { value: string | null | undefined }) {
  const levels = splitEntryLevels(value);
  if (levels.length === 0) return null;
  if (levels.length === 1) return <Field label="Entry" value={levels[0]} copyable />;
  return (
    <>
      {levels.map((level, index) => (
        <Field key={`${level}-${index}`} label={`Entry ${index + 1}`} value={level} copyable />
      ))}
    </>
  );
}

function isDirectional(v: string) {
  return /^(BUY|SELL)(_NOW|_AFTER_RETEST|_LIMIT|_STOP)?$/.test(v);
}

export function AnalysisCard({ result }: { result: AnalysisResult }) {
  const [showDetails, setShowDetails] = useState(false);
  const [showReasoning, setShowReasoning] = useState(false);
  const meta = VERDICT_META[result.verdict] ?? VERDICT_META.NO_TRADE;
  const score = Math.max(0, Math.min(100, result.confidence_score ?? 0));
  const entry = result.entry;
  const showEntry = entry && isDirectional(result.verdict);
  const foundCount = result.confirmations_found?.length ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-3xl border bg-gradient-to-b from-surface/90 to-surface/40 shadow-[0_25px_60px_-25px_rgba(0,0,0,0.7)]"
    >
      {/* SIGNAL HEADER */}
      <div
        className={`relative border-b p-5 sm:p-6 ${meta.tone === "bull" ? "bg-bull/5" : meta.tone === "bear" ? "bg-bear/5" : meta.tone === "warn" ? "bg-warn/5" : ""}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono rounded-md bg-accent px-2 py-0.5 text-xs font-semibold uppercase tracking-wider">
                {result.pair || "Symbol undetected"}
              </span>
              {result.detected_timeframe && (
                <span className="mono rounded-md border px-2 py-0.5 text-xs uppercase tracking-wider text-muted-foreground">
                  {result.detected_timeframe}
                </span>
              )}
              {result.trading_mode && (
                <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs uppercase tracking-wider text-primary">
                  {result.trading_mode}
                </span>
              )}
            </div>
            <div
              className={`mt-3 inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-xl font-bold tracking-wide shadow-lg ${toneClasses(meta.tone)}`}
            >
              {meta.label}
            </div>
            {result.trade_grade && GRADE_META[result.trade_grade] && (
              <div
                className={`mt-2 inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-xs font-semibold ${GRADE_META[result.trade_grade].tone}`}
              >
                <span className="tracking-widest">{GRADE_META[result.trade_grade].stars}</span>
                <span>{GRADE_META[result.trade_grade].label}</span>
              </div>
            )}
            {result.overall_bias && (
              <div className="mt-2 text-[11px]">
                <span className="text-muted-foreground">Overall Bias: </span>
                <span className={`font-semibold ${biasTone(result.overall_bias)}`}>
                  {result.overall_bias}
                </span>
              </div>
            )}
          </div>

          <div className="min-w-[180px]">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-muted-foreground">Confidence</span>
              <span className="font-semibold">
                {CONFIDENCE_LABELS[result.confidence] ?? result.confidence}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-border">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${score}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className={`h-full ${meta.tone === "bull" ? "bg-bull" : meta.tone === "bear" ? "bg-bear" : meta.tone === "warn" ? "bg-warn" : "bg-muted-foreground"}`}
              />
            </div>
            <div className="mono mt-1 text-right text-[10px] text-muted-foreground">
              {score}/100
            </div>
          </div>
        </div>
      </div>

      {/* BREAK-EVEN AREA */}
      {result.break_even_area && (
        <div className="border-b border-primary/30 bg-primary/5 p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            Break-even Area
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{result.break_even_area}</p>
        </div>
      )}

      {/* TRADE PLAN — the meat */}
      {showEntry && (
        <div className="border-b p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Trade Plan · tap Copy on each level
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <EntryLevelsField value={entry.entry_price_or_zone} />
            <Field label="Stop Loss" value={entry.stop_loss} copyable />
            <Field label="Break-even" value={entry.break_even_level} copyable />
            <Field label="TP1" value={entry.take_profit_1} copyable />
            <Field label="TP2" value={entry.take_profit_2} copyable />
            <Field label="TP3" value={entry.take_profit_3} copyable />
            <Field label="Entry Timeframe" value={entry.entry_timeframe} />
          </div>
          {entry.entry_reason && (
            <div className="mt-3 rounded-md border bg-surface-elevated/50 p-3 text-sm">
              <span className="text-muted-foreground">Why: </span>
              {entry.entry_reason}
            </div>
          )}
        </div>
      )}

      {/* WAIT explanation */}
      {result.wait_explanation && !showEntry && (
        <div className="border-b border-warn/30 bg-warn/5 p-5 sm:p-6">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-warn">
            Wait for entry — what's needed
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Missing" value={result.wait_explanation.what_is_missing} />
            <Field label="Where" value={result.wait_explanation.where} />
            <Field label="Timeframe" value={result.wait_explanation.which_timeframe} />
          </div>
        </div>
      )}

      {result.mentor_assessment && (
        <div className="border-b p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            Mentor comparison
          </div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {result.mentor_assessment.trader_belief && (
              <Field label="What you believe" value={result.mentor_assessment.trader_belief} />
            )}
            <Field label="Mentor verdict" value={result.mentor_assessment.verdict} />
            <EvidenceList
              label="What the strategy requires"
              items={result.mentor_assessment.strategy_requires}
              tone="muted"
            />
            <EvidenceList
              label="What the chart confirms"
              items={result.mentor_assessment.chart_confirms}
              tone="bull"
            />
            <EvidenceList
              label="Still missing"
              items={result.mentor_assessment.missing_confirmations}
              tone="warn"
            />
          </div>
        </div>
      )}

      {/* HTF Bias Ladder */}
      {!!result.htf_ladder?.length && (
        <div className="border-b p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Higher Timeframe Bias
          </div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {result.htf_ladder.map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="mono w-16 shrink-0 rounded bg-accent px-1.5 py-0.5 text-center text-xs uppercase">
                  {t.timeframe}
                </span>
                <span className={`font-semibold ${biasTone(t.bias)}`}>{t.bias}</span>
                {t.note && (
                  <span className="text-xs text-muted-foreground truncate">— {t.note}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confluences found — top 5 + rest counter */}
      {foundCount > 0 && (
        <div className="border-b p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-bull">
            Confluences found · {foundCount}
          </div>
          <ul className="mt-2 space-y-1.5">
            {(result.confirmations_found ?? []).slice(0, 5).map((c, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className="text-bull mt-0.5">✓</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
          {foundCount > 5 && (
            <div className="mt-2 text-xs font-medium text-primary">
              +{foundCount - 5} additional confirmations found
            </div>
          )}
        </div>
      )}

      {/* Details toggle — everything extra */}
      <button
        onClick={() => setShowDetails((x) => !x)}
        className="flex w-full items-center justify-between p-5 text-left text-sm font-medium hover:bg-accent/40 sm:px-6"
      >
        <span>{showDetails ? "Hide" : "Show"} full breakdown</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`transition-transform ${showDetails ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {showDetails && (
        <div className="border-t">
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 sm:p-6">
            <Field label="Detected Pattern" value={result.detected_pattern} />
            <Field label="Trend" value={result.trend} />
            <Field label="Market Structure" value={result.market_structure} />
            <Field label="HTF Bias" value={result.higher_timeframe_bias} />
            <Field label="LTF Confirmation" value={result.lower_timeframe_confirmation} />
            <Field label="Risk Rating" value={result.risk_rating} />
            <Field label="Support" value={result.support} />
            <Field label="Resistance" value={result.resistance} />
            <Field label="Supply Zone" value={result.supply_zone} />
            <Field label="Demand Zone" value={result.demand_zone} />
            <Field label="Liquidity" value={result.liquidity} />
            <Field label="Invalidation" value={result.invalidation_area} />
            <Field label="Target Area" value={result.target_area} />
            {!!result.candlestick_patterns?.length && (
              <Field label="Candlestick Patterns" value={result.candlestick_patterns.join(", ")} />
            )}
            {!!result.visible_indicators?.length && (
              <Field label="Visible Indicators" value={result.visible_indicators.join(", ")} />
            )}
            {!!result.visible_drawings?.length && (
              <Field label="Visible Drawings" value={result.visible_drawings.join(", ")} />
            )}
            {!!result.visible_annotations?.length && (
              <Field label="Chart Annotations" value={result.visible_annotations.join(", ")} />
            )}
          </div>

          {result.pattern_validation && (
            <div className="border-t p-5 sm:p-6">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Pattern Validation{" "}
                {result.pattern_validation.name ? `· ${result.pattern_validation.name}` : ""}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {[
                  ["Valid", result.pattern_validation.valid],
                  ["Complete", result.pattern_validation.complete],
                  ["Price inside", result.pattern_validation.price_inside],
                  ["Breakout", result.pattern_validation.breakout],
                  ["Breakout confirmed", result.pattern_validation.breakout_confirmed],
                  ["Retested", result.pattern_validation.retested],
                  ["Agrees w/ strategies", result.pattern_validation.agrees_with_strategies],
                  ["Tradable", result.pattern_validation.tradable],
                ].map(([label, val]) => (
                  <div key={label as string} className="flex items-center gap-2">
                    <span className={val ? "text-bull" : "text-muted-foreground"}>
                      {val ? "✓" : "·"}
                    </span>
                    <span className="text-muted-foreground">{label as string}</span>
                  </div>
                ))}
              </div>
              {result.pattern_validation.notes && (
                <p className="mt-2 text-sm text-muted-foreground">
                  {result.pattern_validation.notes}
                </p>
              )}
            </div>
          )}

          {!!result.confirmations_missing?.length && (
            <div className="border-t p-5 sm:p-6">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Nice-to-have (not required)
              </div>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {result.confirmations_missing.slice(0, 6).map((c, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-0.5">·</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!!result.timeframe_notes?.length && (
            <div className="border-t p-5 sm:p-6">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Timeframe breakdown
              </div>
              <div className="mt-2 space-y-2">
                {result.timeframe_notes.map((t, i) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <span className="mono w-16 shrink-0 rounded bg-accent px-1.5 py-0.5 text-center text-xs">
                      {t.timeframe}
                    </span>
                    <span className="text-muted-foreground">{t.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!!result.warnings?.length && (
            <div className="border-t border-warn/30 bg-warn/5 p-4 sm:p-5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-warn">
                Warnings
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {result.warnings.map((w, i) => (
                  <li key={i}>⚠ {w}</li>
                ))}
              </ul>
            </div>
          )}

          {result.reasoning && (
            <div className="border-t">
              <button
                onClick={() => setShowReasoning((x) => !x)}
                className="flex w-full items-center justify-between p-5 text-left hover:bg-accent/40 sm:p-6"
              >
                <span className="font-semibold">AI Reasoning</span>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`transition-transform ${showReasoning ? "rotate-180" : ""}`}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {showReasoning && (
                <div className="prose prose-invert prose-sm max-w-none px-5 pb-6 sm:px-6">
                  <ReactMarkdown>{result.reasoning}</ReactMarkdown>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
