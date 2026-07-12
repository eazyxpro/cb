import { motion } from "framer-motion";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

export interface AnalysisResult {
  pair: string | null;
  detected_timeframe: string | null;
  verdict: string;
  confidence: string;
  confidence_score: number | null;
  matched_strategy_name: string | null;
  matched_strategy_id: string | null;
  why_this_strategy: string | null;
  detected_pattern: string | null;
  higher_timeframe_bias: string | null;
  lower_timeframe_confirmation: string | null;
  trend: string | null;
  market_structure: string | null;
  support: string | null;
  resistance: string | null;
  supply_zone: string | null;
  demand_zone: string | null;
  liquidity: string | null;
  confirmations_found: string[] | null;
  confirmations_missing: string[] | null;
  invalidation_area: string | null;
  target_area: string | null;
  stop_loss: string | null;
  take_profit: string | null;
  risk_rating: string | null;
  timeframe_notes: Array<{ timeframe: string; note: string }> | null;
  needs_more_timeframes?: boolean | null;
  requested_timeframes?: string[] | null;
  reasoning: string | null;
  warnings: string[] | null;
}

const VERDICT_META: Record<string, { label: string; tone: "bull" | "bear" | "warn" | "muted" }> = {
  possible_buy: { label: "Possible Buy Opportunity", tone: "bull" },
  possible_sell: { label: "Possible Sell Opportunity", tone: "bear" },
  wait: { label: "Wait", tone: "warn" },
  no_trade: { label: "No Trade", tone: "muted" },
  setup_developing: { label: "Setup Developing", tone: "warn" },
  needs_confirmation: { label: "Needs Confirmation", tone: "warn" },
  avoid: { label: "Avoid Trading", tone: "bear" },
  invalid_setup: { label: "Invalid Setup", tone: "muted" },
  no_strategy_match: { label: "No Strategy Match", tone: "muted" },
};

const CONFIDENCE_LABELS: Record<string, string> = {
  very_high: "Very High",
  high: "High",
  medium: "Medium",
  low: "Low",
  very_low: "Very Low",
};

function toneClasses(tone: "bull" | "bear" | "warn" | "muted") {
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

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 text-sm">{value}</div>
    </div>
  );
}

export function AnalysisCard({ result }: { result: AnalysisResult }) {
  const [expanded, setExpanded] = useState(false);
  const meta = VERDICT_META[result.verdict] ?? VERDICT_META.no_trade;
  const score = result.confidence_score ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass overflow-hidden rounded-2xl"
    >
      <div className="border-b p-5 sm:p-6">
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
            </div>
            <div className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold ${toneClasses(meta.tone)}`}>
              {meta.label}
            </div>
            {result.matched_strategy_name && (
              <div className="mt-2 text-xs text-muted-foreground">
                Strategy: <span className="text-foreground font-medium">{result.matched_strategy_name}</span>
              </div>
            )}
          </div>

          <div className="min-w-[180px]">
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-muted-foreground">Confidence</span>
              <span className="font-semibold">{CONFIDENCE_LABELS[result.confidence] ?? result.confidence}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-border">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${score}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
                className={`h-full ${meta.tone === "bull" ? "bg-bull" : meta.tone === "bear" ? "bg-bear" : meta.tone === "warn" ? "bg-warn" : "bg-muted-foreground"}`}
              />
            </div>
            <div className="mono mt-1 text-right text-[10px] text-muted-foreground">{score}/100</div>
          </div>
        </div>
      </div>

      {result.needs_more_timeframes && (
        <div className="border-b border-warn/30 bg-warn/5 p-4 sm:p-5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-warn">More context needed</div>
          <p className="mt-1.5 text-sm">
            Upload another screenshot from your gallery to confirm this setup
            {result.requested_timeframes?.length
              ? `. Suggested timeframes: ${result.requested_timeframes.join(", ")}.`
              : "."}
          </p>
        </div>
      )}


      {result.why_this_strategy && (
        <div className="border-b bg-surface-elevated/50 p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Why this strategy
          </div>
          <p className="mt-1.5 text-sm leading-relaxed">{result.why_this_strategy}</p>
        </div>
      )}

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
        <Field label="Invalidation Area" value={result.invalidation_area} />
        <Field label="Target Area" value={result.target_area} />
        <Field label="Stop Loss (per strategy)" value={result.stop_loss} />
        <Field label="Take Profit (per strategy)" value={result.take_profit} />
      </div>

      {(result.confirmations_found?.length || result.confirmations_missing?.length) && (
        <div className="grid gap-4 border-t p-5 sm:grid-cols-2 sm:p-6">
          {!!result.confirmations_found?.length && (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-bull">Confirmations found</div>
              <ul className="mt-2 space-y-1.5">
                {result.confirmations_found.map((c, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className="text-bull mt-0.5">✓</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!result.confirmations_missing?.length && (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-warn">Confirmations missing</div>
              <ul className="mt-2 space-y-1.5">
                {result.confirmations_missing.map((c, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className="text-warn mt-0.5">•</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {!!result.timeframe_notes?.length && (
        <div className="border-t p-5 sm:p-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Timeframe breakdown</div>
          <div className="mt-2 space-y-2">
            {result.timeframe_notes.map((t, i) => (
              <div key={i} className="flex gap-3 text-sm">
                <span className="mono w-16 shrink-0 rounded bg-accent px-1.5 py-0.5 text-center text-xs">{t.timeframe}</span>
                <span className="text-muted-foreground">{t.note}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!!result.warnings?.length && (
        <div className="border-t border-warn/30 bg-warn/5 p-4 sm:p-5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-warn">Warnings</div>
          <ul className="mt-2 space-y-1 text-sm">
            {result.warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}
          </ul>
        </div>
      )}

      {result.reasoning && (
        <div className="border-t">
          <button
            onClick={() => setExpanded((x) => !x)}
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
              className={`transition-transform ${expanded ? "rotate-180" : ""}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          {expanded && (
            <div className="prose prose-invert prose-sm max-w-none px-5 pb-6 sm:px-6">
              <ReactMarkdown>{result.reasoning}</ReactMarkdown>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
