import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TrendingUp, TrendingDown, Activity } from "lucide-react";
import { Reveal } from "./AuroraFX";

/* Live, self-animating markets board — simulated ticks so the page always feels
   alive. No external data source required. Seeded from the user's reference
   pairs (FlipX / FX Vol / SFX Vol). */

type Quote = {
  name: string;
  price: number;
  prev: number;
  change: number;
  pct: number;
  high: number;
  low: number;
};

const SEED: Omit<Quote, "prev">[] = [
  { name: "FlipX 1", price: 112019, change: -22300, pct: -0.2, high: 112450, low: 111720 },
  { name: "FlipX 2", price: 108478, change: -9700, pct: -0.09, high: 108910, low: 108210 },
  { name: "FlipX 3", price: 103139, change: -6400, pct: -0.06, high: 103520, low: 102760 },
  { name: "FlipX 4", price: 88124, change: 20300, pct: 0.23, high: 88560, low: 87610 },
  { name: "FlipX 5", price: 62694, change: 33800, pct: 0.54, high: 63010, low: 62180 },
  { name: "FX Vol 20", price: 117788.61, change: 11161, pct: 0.09, high: 118806, low: 117300 },
  { name: "FX Vol 40", price: 202234.8, change: 140719, pct: 0.7, high: 203082, low: 200457 },
  { name: "FX Vol 60", price: 34854.84, change: -127525, pct: -3.53, high: 36174, low: 34351 },
  { name: "FX Vol 80", price: 61022.79, change: -57941, pct: -0.94, high: 61988, low: 59976 },
  { name: "FX Vol 99", price: 37305.44, change: -74402, pct: -1.96, high: 38069, low: 36968 },
  { name: "SFX Vol 20", price: 40931.16, change: -106776, pct: -2.54, high: 42060, low: 40908 },
  { name: "SFX Vol 40", price: 102162.7, change: 195700, pct: 1.94, high: 103125, low: 98039 },
  { name: "SFX Vol 60", price: 363929.64, change: -350347, pct: -0.95, high: 372169, low: 355912 },
  { name: "SFX Vol 80", price: 172972.75, change: 807348, pct: 4.9, high: 177089, low: 163657 },
  { name: "SFX Vol 99", price: 4475.84, change: -1699, pct: -0.38, high: 4552, low: 4299 },
];

const FMT = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FMT_INT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function LiveRow({ q }: { q: Quote }) {
  const up = q.price >= q.prev;
  const dirUp = q.pct >= 0;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/5 px-3 py-2.5 last:border-b-0">
      <div className="min-w-0">
        <div className="truncate text-sm font-bold text-foreground">{q.name}</div>
        <div className={`flex items-center gap-1 text-xs font-semibold ${dirUp ? "text-cyan-400" : "text-rose-400"}`}>
          {dirUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {dirUp ? "+" : ""}
          {FMT_INT.format(q.change)} {dirUp ? "+" : ""}
          {q.pct.toFixed(2)}%
        </div>
      </div>
      <div className="flex items-center gap-4 text-right">
        <div className="hidden sm:flex flex-col text-muted-foreground">
          <span className="text-[10px] uppercase tracking-wider">Low</span>
          <span className="font-mono text-xs">{FMT.format(q.low)}</span>
        </div>
        <div className="hidden sm:flex flex-col text-muted-foreground">
          <span className="text-[10px] uppercase tracking-wider">High</span>
          <span className="font-mono text-xs">{FMT.format(q.high)}</span>
        </div>
        <div className="w-24 text-right">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={q.price.toFixed(2)}
              initial={{ opacity: 0.4, backgroundColor: up ? "rgba(0,240,255,0.22)" : "rgba(244,63,94,0.22)" }}
              animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className="block rounded font-mono text-sm font-bold text-foreground"
            >
              {FMT.format(q.price)}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export function LiveMarkets() {
  const [quotes, setQuotes] = useState<Quote[]>(() => SEED.map((s) => ({ ...s, prev: s.price })));

  useEffect(() => {
    const id = window.setInterval(() => {
      setQuotes((qs) =>
        qs.map((q) => {
          const drift = (Math.random() - 0.5) * q.price * 0.0022;
          const price = Math.max(0.01, q.price + drift);
          const delta = price - q.prev;
          const change = q.change + delta;
          const pct = q.price ? (change / (price - change)) * 100 : q.pct;
          return {
            ...q,
            prev: q.price,
            price,
            change,
            pct: Math.max(-9.99, Math.min(9.99, Number.isFinite(pct) ? pct : q.pct)),
            high: Math.max(q.high, price),
            low: Math.min(q.low, price),
          };
        }),
      );
    }, 1800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <section className="relative px-4 py-16 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <Reveal>
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-cyan-400" />
              <h2 className="font-aurora text-2xl font-bold tracking-tight sm:text-3xl">
                Live Markets
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              streaming
            </span>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <div className="aurora-glass max-h-[28rem] overflow-y-auto rounded-2xl">
            {quotes.map((q) => (
              <LiveRow key={q.name} q={q} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
