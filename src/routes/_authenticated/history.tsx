import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [{ title: "Trading Journal — Eazy X Capital" }, { name: "robots", content: "noindex" }],
  }),
  component: HistoryPage,
});

type Outcome = "win" | "loss" | "open" | "breakeven" | null;
type Currency = "USD" | "ZAR" | "EUR" | "GBP" | "NGN";
const CURRENCIES: Currency[] = ["USD", "ZAR", "EUR", "GBP", "NGN"];
const CURRENCY_SYMBOL: Record<Currency, string> = {
  USD: "$",
  ZAR: "R",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
};

interface Analysis {
  id: string;
  pair: string | null;
  verdict: string;
  confidence: string | null;
  confidence_score: number | null;
  image_count: number;
  created_at: string;
  mode?: string | null;
  outcome?: Outcome;
  pnl_amount?: number | null;
  pnl_currency?: Currency | null;
  journal_notes?: string | null;
  parent_analysis_id?: string | null;
  analysis_kind?: "initial" | "re_entry" | string | null;
}

function verdictClass(v: string) {
  const upper = v.toUpperCase();
  if (upper.includes("BUY")) return "text-bull border-bull/40 bg-bull/10";
  if (upper.includes("SELL")) return "text-bear border-bear/40 bg-bear/10";
  return "text-muted-foreground border-border bg-surface-elevated";
}

function formatVerdict(v: string) {
  if (v === "BUY") return "BUY NOW";
  if (v === "SELL") return "SELL NOW";
  return v.replace(/_/g, " ");
}

function HistoryPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "buy" | "sell" | "wait">("all");
  const [mode, setMode] = useState<"all" | "scalping" | "day" | "swing">("all");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | "win" | "loss" | "open" | "unmarked">(
    "all",
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const continueAnalysis = (id: string) => {
    try {
      localStorage.setItem("rfg-continue-analysis-id", id);
    } catch {
      /* ignore */
    }
    void navigate({ to: "/" });
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const auth = await authHeaders();
      const res = await fetch("/api/history", { headers: auth });
      if (res.ok) {
        const data = await res.json();
        setItems(data.analyses ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (id: string, changes: Partial<Analysis>) => {
    const auth = await authHeaders();
    const res = await fetch("/api/history", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify({ id, ...changes }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((a) => (a.id === id ? { ...a, ...changes } : a)));
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this entry? This cannot be undone.")) return;
    const auth = await authHeaders();
    const res = await fetch(`/api/history?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: auth,
    });
    if (res.ok) setItems((prev) => prev.filter((a) => a.id !== id));
  };

  const clearAll = async () => {
    if (!confirm("Clear ALL journal entries? This cannot be undone.")) return;
    const auth = await authHeaders();
    const res = await fetch(`/api/history?all=1`, { method: "DELETE", headers: auth });
    if (res.ok) setItems([]);
  };

  const filtered = useMemo(() => {
    return items.filter((a) => {
      if (q.trim()) {
        const needle = q.trim().toLowerCase();
        if (!(a.pair ?? "").toLowerCase().includes(needle)) return false;
      }
      if (filter !== "all") {
        const v = a.verdict.toLowerCase();
        if (filter === "buy" && !v.includes("buy")) return false;
        if (filter === "sell" && !v.includes("sell")) return false;
        if (filter === "wait" && !(v.includes("wait") || v.includes("no "))) return false;
      }
      if (mode !== "all" && (a.mode ?? "") !== mode) return false;
      if (outcomeFilter !== "all") {
        if (outcomeFilter === "unmarked" && a.outcome) return false;
        if (outcomeFilter !== "unmarked" && a.outcome !== outcomeFilter) return false;
      }
      return true;
    });
  }, [items, q, filter, mode, outcomeFilter]);

  const stats = useMemo(() => {
    const closed = items.filter((a) => a.outcome === "win" || a.outcome === "loss");
    const wins = closed.filter((a) => a.outcome === "win").length;
    const losses = closed.filter((a) => a.outcome === "loss").length;
    const open = items.filter((a) => a.outcome === "open").length;
    const winRate = closed.length ? Math.round((wins / closed.length) * 100) : 0;
    // Aggregate P/L per currency
    const pnlByCcy: Record<string, number> = {};
    for (const a of items) {
      if (a.pnl_amount != null && a.pnl_currency) {
        pnlByCcy[a.pnl_currency] = (pnlByCcy[a.pnl_currency] ?? 0) + Number(a.pnl_amount);
      }
    }
    return { wins, losses, open, winRate, total: items.length, pnlByCcy };
  }, [items]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-12">
      <div className="mb-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
        >
          <span aria-hidden>←</span> Back
        </Link>
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Trading Journal</h1>
          <p className="text-sm text-muted-foreground">
            Every scan you've saved. Mark outcomes to track your real edge.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/" className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent">
            New scan
          </Link>
          {items.length > 0 && (
            <button
              onClick={clearAll}
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/20"
            >
              Clear journal
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard
          label="Win rate"
          value={`${stats.winRate}%`}
          sub={`${stats.wins}W · ${stats.losses}L`}
          tone="bull"
        />
        <StatCard
          label="Open trades"
          value={String(stats.open)}
          sub="Awaiting outcome"
          tone="warn"
        />
        <StatCard label="Total scans" value={String(stats.total)} sub="All time" />
        <StatCard
          label="Net P/L"
          value={
            Object.keys(stats.pnlByCcy).length === 0
              ? "—"
              : Object.entries(stats.pnlByCcy)
                  .map(([c, v]) => `${CURRENCY_SYMBOL[c as Currency] ?? ""}${v.toFixed(0)}`)
                  .join(" · ")
          }
          sub="All currencies"
          tone={Object.values(stats.pnlByCcy).reduce((a, b) => a + b, 0) >= 0 ? "bull" : "bear"}
        />
      </div>

      {/* Filters */}
      <div className="glass mb-4 flex flex-wrap items-center gap-2 rounded-xl p-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search pair (e.g. XAUUSD)"
          className="min-w-[160px] flex-1 rounded-md border bg-background px-3 py-1.5 text-sm"
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="all">All verdicts</option>
          <option value="buy">Buy</option>
          <option value="sell">Sell</option>
          <option value="wait">Wait / No trade</option>
        </select>
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="all">All modes</option>
          <option value="scalping">Scalping</option>

          <option value="day">Day</option>
          <option value="swing">Swing</option>
        </select>
        <select
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value as typeof outcomeFilter)}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="all">All outcomes</option>
          <option value="win">Wins</option>
          <option value="loss">Losses</option>
          <option value="open">Open</option>
          <option value="unmarked">Unmarked</option>
        </select>
      </div>

      {loading ? (
        <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
          Loading history…
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
          {items.length === 0
            ? "No scans yet. Drop a chart on the home page to get started."
            : "Nothing matches these filters."}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((a) => {
            const expanded = expandedId === a.id;
            return (
              <div key={a.id} className="glass rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${verdictClass(a.verdict)}`}
                    >
                      {formatVerdict(a.verdict)}
                    </span>
                    <span className="mono text-xs text-muted-foreground truncate">
                      {a.pair ?? "—"}
                    </span>
                    {a.mode && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase tracking-wider">
                        {a.mode}
                      </span>
                    )}
                    {a.analysis_kind === "re_entry" && (
                      <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                        Re-entry
                      </span>
                    )}
                    {a.outcome && <OutcomeBadge outcome={a.outcome} />}
                    {a.pnl_amount != null && a.pnl_currency && (
                      <span
                        className={`mono text-xs font-semibold ${a.pnl_amount >= 0 ? "text-bull" : "text-bear"}`}
                      >
                        {a.pnl_amount >= 0 ? "+" : ""}
                        {CURRENCY_SYMBOL[a.pnl_currency]}
                        {Number(a.pnl_amount).toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="mono text-xs text-muted-foreground hidden sm:inline">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                    <button
                      onClick={() => setExpandedId(expanded ? null : a.id)}
                      className="rounded-md border px-2 py-1 text-xs hover:bg-accent"
                    >
                      {expanded ? "Close" : "Log outcome"}
                    </button>
                    <button
                      onClick={() => continueAnalysis(a.id)}
                      className="rounded-md border border-primary/40 bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20"
                      aria-label="Find a re-entry from this analysis"
                      title="Find a re-entry from this setup"
                    >
                      Re-entry
                    </button>
                    <button
                      onClick={() => void remove(a.id)}
                      className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs text-destructive hover:bg-destructive/20"
                      aria-label="Delete entry"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {a.confidence ?? ""}
                  {a.confidence_score != null ? ` · score ${a.confidence_score}` : ""}
                  {" · "}
                  {a.image_count} image{a.image_count === 1 ? "" : "s"}
                </div>

                {expanded && (
                  <div className="mt-3 border-t pt-3 space-y-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                        Outcome
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(["win", "loss", "breakeven", "open"] as const).map((o) => (
                          <button
                            key={o}
                            onClick={() => patch(a.id, { outcome: a.outcome === o ? null : o })}
                            className={`rounded-md border px-3 py-1 text-xs font-medium capitalize transition ${
                              a.outcome === o
                                ? o === "win"
                                  ? "border-bull bg-bull/15 text-bull"
                                  : o === "loss"
                                    ? "border-bear bg-bear/15 text-bear"
                                    : o === "open"
                                      ? "border-warn bg-warn/15 text-warn"
                                      : "border-primary bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {o}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          P/L amount
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={a.pnl_amount ?? ""}
                          onBlur={(e) => {
                            const v = e.target.value === "" ? null : Number(e.target.value);
                            if (v !== (a.pnl_amount ?? null)) void patch(a.id, { pnl_amount: v });
                          }}
                          placeholder="0.00"
                          className="w-full rounded-md border bg-background px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Currency
                        </div>
                        <select
                          value={a.pnl_currency ?? "USD"}
                          onChange={(e) =>
                            void patch(a.id, { pnl_currency: e.target.value as Currency })
                          }
                          className="rounded-md border bg-background px-2 py-1.5 text-sm"
                        >
                          {CURRENCIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                        Notes (optional)
                      </div>
                      <textarea
                        defaultValue={a.journal_notes ?? ""}
                        onBlur={(e) => {
                          if (e.target.value !== (a.journal_notes ?? "")) {
                            void patch(a.id, { journal_notes: e.target.value });
                          }
                        }}
                        placeholder="What went well? What did you learn?"
                        rows={2}
                        className="w-full rounded-md border bg-background px-3 py-1.5 text-sm resize-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "bull" | "bear" | "warn";
}) {
  const toneClass =
    tone === "bull"
      ? "text-bull"
      : tone === "bear"
        ? "text-bear"
        : tone === "warn"
          ? "text-warn"
          : "text-foreground";
  return (
    <div className="glass rounded-xl p-3 sm:p-4">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className={`mt-1 text-lg sm:text-2xl font-bold ${toneClass}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  if (!outcome) return null;
  const cls =
    outcome === "win"
      ? "border-bull/40 bg-bull/10 text-bull"
      : outcome === "loss"
        ? "border-bear/40 bg-bear/10 text-bear"
        : outcome === "open"
          ? "border-warn/40 bg-warn/10 text-warn"
          : "border-primary/40 bg-primary/10 text-primary";
  return (
    <span
      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${cls}`}
    >
      {outcome}
    </span>
  );
}
