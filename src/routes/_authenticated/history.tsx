import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [
      { title: "Scan history — RFG AI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HistoryPage,
});

interface Analysis {
  id: string;
  pair: string | null;
  verdict: string;
  confidence: string | null;
  confidence_score: number | null;
  image_count: number;
  created_at: string;
  mode?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  result_json?: any;
}

function verdictClass(v: string) {
  const upper = v.toUpperCase();
  if (upper.includes("BUY")) return "text-bull border-bull/40 bg-bull/10";
  if (upper.includes("SELL")) return "text-bear border-bear/40 bg-bear/10";
  return "text-muted-foreground border-border bg-surface-elevated";
}

function HistoryPage() {
  const [items, setItems] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "buy" | "sell" | "wait">("all");
  const [mode, setMode] = useState<"all" | "scalping" | "intraday" | "day" | "swing">("all");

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
      return true;
    });
  }, [items, q, filter, mode]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Scan History</h1>
          <p className="text-sm text-muted-foreground">
            Every chart you've scanned. Pick up where you left off any time.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
        >
          New scan
        </Link>
      </div>

      <div className="glass mb-4 flex flex-wrap items-center gap-2 rounded-xl p-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search pair (e.g. XAUUSD)"
          className="min-w-[180px] flex-1 rounded-md border bg-background px-3 py-1.5 text-sm"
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
          <option value="intraday">Intraday</option>
          <option value="day">Day</option>
          <option value="swing">Swing</option>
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
          {filtered.map((a) => (
            <div key={a.id} className="glass rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${verdictClass(
                      a.verdict,
                    )}`}
                  >
                    {a.verdict}
                  </span>
                  <span className="mono text-xs text-muted-foreground">
                    {a.pair ?? "—"}
                  </span>
                  {a.mode && (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase tracking-wider">
                      {a.mode}
                    </span>
                  )}
                </div>
                <span className="mono text-xs text-muted-foreground">
                  {new Date(a.created_at).toLocaleString()}
                </span>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {a.confidence ?? ""}
                {a.confidence_score != null ? ` · score ${a.confidence_score}` : ""}
                {" · "}
                {a.image_count} image{a.image_count === 1 ? "" : "s"}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
