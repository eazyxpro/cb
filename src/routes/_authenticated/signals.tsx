import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/signals")({
  head: () => ({
    meta: [
      { title: "Live Trading Signals — Eazy X Capital" },
      {
        name: "description",
        content:
          "Your Eazy X Capital trading signals: pair, order type, entry, stop loss and take profit levels with live trade updates.",
      },
      { property: "og:title", content: "Live Trading Signals — Eazy X Capital" },
      {
        property: "og:description",
        content: "Entry, stop loss, take profits and live updates for every Eazy X Capital signal.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SignalsFeed,
});

interface SignalRow {
  id: string;
  pair: string;
  order_type: string;
  entry: string | null;
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
  tp3: string | null;
  risk_note: string | null;
  confidence: number | null;
  notes: string | null;
  published_at: string | null;
  created_at: string;
}

interface UpdateRow {
  id: string;
  signal_id: string;
  kind: string;
  message: string | null;
  created_at: string;
}

function SignalsFeed() {
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [updates, setUpdates] = useState<UpdateRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const db = supabase as any;
      const { data } = await db
        .from("signals")
        .select("*")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(50);
      const rows: SignalRow[] = data ?? [];
      let upd: UpdateRow[] = [];
      if (rows.length) {
        const { data: u } = await db
          .from("signal_updates")
          .select("*")
          .in(
            "signal_id",
            rows.map((row) => row.id),
          )
          .order("created_at", { ascending: false });
        upd = u ?? [];
      }
      if (cancelled) return;
      setSignals(rows);
      setUpdates(upd);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="font-display text-2xl font-black">Live signals</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Every signal you are entitled to, with live trade updates.
      </p>

      {loading && <p className="mt-6 text-sm text-muted-foreground">Loading signals…</p>}
      {!loading && !signals.length && (
        <div className="glass mt-6 rounded-2xl p-6 text-sm text-muted-foreground">
          No signals available for your plan yet.
        </div>
      )}

      <div className="mt-6 space-y-3">
        {signals.map((signal) => (
          <article key={signal.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-black">
                {signal.pair} · {signal.order_type.replace("_", " ").toUpperCase()}
              </h2>
              <span className="text-[11px] text-muted-foreground">
                {new Date(signal.published_at ?? signal.created_at).toLocaleString()}
              </span>
            </div>
            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
              {[
                ["Entry", signal.entry],
                ["SL", signal.stop_loss],
                ["TP1", signal.tp1],
                ["TP2", signal.tp2],
                ["TP3", signal.tp3],
                ["Risk", signal.risk_note],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border bg-background/50 px-2 py-1.5">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                    {label}
                  </div>
                  <div className="font-semibold">{value || "—"}</div>
                </div>
              ))}
            </div>
            {signal.notes && <p className="mt-3 text-xs text-muted-foreground">{signal.notes}</p>}
            {updates.filter((u) => u.signal_id === signal.id).length > 0 && (
              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                {updates
                  .filter((u) => u.signal_id === signal.id)
                  .map((u) => (
                    <li key={u.id}>
                      {new Date(u.created_at).toLocaleString()} · {u.kind.replace(/_/g, " ")}
                      {u.message ? ` · ${u.message}` : ""}
                    </li>
                  ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </main>
  );
}
