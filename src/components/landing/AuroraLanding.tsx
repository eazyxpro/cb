import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  ScanLine,
  Brain,
  ShieldCheck,
  Zap,
  Clock,
  LineChart,
  ChevronDown,
  CheckCircle2,
  Quote,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { AuroraBackground, MagneticButton, Reveal } from "./AuroraFX";
import { LiveMarkets } from "./LiveMarkets";

/* ================= popups (behavior kept identical) ================= */

type Broker = {
  id: string;
  name: string;
  logo_url?: string | null;
  description: string;
  feature_1?: string | null;
  feature_2?: string | null;
  feature_3?: string | null;
  referral_url: string;
  referral_code?: string | null;
};

type Announcement = {
  id: string;
  title: string;
  body: string;
  priority: "low" | "normal" | "high" | "urgent";
};

function PublicAnnouncementPopup() {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/admin-settings?announcements=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const first = data?.announcements?.[0] as Announcement | undefined;
        if (first && localStorage.getItem(`eazyxpro-announcement-${first.id}`) !== "1") {
          setAnnouncement(first);
          setOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!open || !announcement) return null;
  const dismiss = () => {
    localStorage.setItem(`eazyxpro-announcement-${announcement.id}`, "1");
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/80 px-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="aurora-glass relative w-full max-w-md rounded-3xl border border-cyan-400/30 shadow-[0_0_100px_-20px_rgba(0,240,255,0.5)]"
      >
        <button
          onClick={dismiss}
          className="absolute right-6 top-6 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/5 text-xl text-muted-foreground transition hover:bg-white/10 hover:text-white"
          aria-label="Close"
        >
          ×
        </button>
        <div className="p-8 sm:p-10">
          <div className="flex items-center gap-3">
            <img src="/eazyxpro-logo.png" alt="Eazy X Capital" className="h-8 w-8 object-contain" />
            <div className="inline-flex rounded-full border border-cyan-400/40 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Official Update
            </div>
          </div>
          <h3 className="mt-6 font-aurora text-2xl font-bold leading-tight sm:text-3xl">
            {announcement.title}
          </h3>
          <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground sm:text-base">
            {announcement.body}
          </p>
          <button
            onClick={dismiss}
            className="aurora-glow mt-8 w-full rounded-2xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 py-4 text-sm font-bold uppercase tracking-widest text-white transition hover:opacity-90"
          >
            Acknowledge
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function RecommendedBrokerPopup() {
  const [broker, setBroker] = useState<Broker | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("rfg-broker-dismissed") === "1") return;
    fetch("/api/admin-settings?brokers=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const first = data?.brokers?.[0] as Broker | undefined;
        if (first) {
          setBroker(first);
          setOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!open || !broker) return null;
  const features = [broker.feature_1, broker.feature_2, broker.feature_3].filter(
    Boolean,
  ) as string[];
  const dismiss = () => {
    localStorage.setItem("rfg-broker-dismissed", "1");
    setOpen(false);
  };
  const openBroker = () => {
    void fetch("/api/admin-settings?broker-click=1", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brokerId: broker.id }),
    });
    window.open(broker.referral_url, "_blank", "noopener,noreferrer");
  };
  const copyCode = async () => {
    if (broker.referral_code) await navigator.clipboard?.writeText(broker.referral_code);
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 px-4 backdrop-blur-sm">
      <div className="aurora-glass relative w-full max-w-md rounded-3xl border border-cyan-400/30 p-6 shadow-[0_0_80px_-20px_rgba(0,240,255,0.4)]">
        <button
          onClick={dismiss}
          className="absolute right-4 top-4 rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Close"
        >
          ×
        </button>
        <div className="inline-flex rounded-full border border-cyan-400/40 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
          ★ Recommended Broker
        </div>
        <div className="mt-5 flex items-center gap-3">
          {broker.logo_url ? (
            <img src={broker.logo_url} alt="" className="h-12 w-12 rounded-xl border object-cover" />
          ) : (
            <div className="grid h-12 w-12 place-items-center rounded-xl border bg-cyan-500/10 font-black text-cyan-300">
              {broker.name[0]}
            </div>
          )}
          <div>
            <h3 className="font-aurora text-xl font-bold">{broker.name}</h3>
            <p className="text-xs text-muted-foreground">Officially recommended by Eazy X Capital</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{broker.description}</p>
        {features.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {features.map((feature) => (
              <div key={feature} className="rounded-lg border px-2 py-2 text-center text-[11px]">
                {feature}
              </div>
            ))}
          </div>
        )}
        {broker.referral_code && (
          <button
            onClick={copyCode}
            className="mt-4 w-full rounded-lg border px-3 py-2 text-xs text-muted-foreground hover:text-cyan-300"
          >
            Copy partner code: <span className="font-mono text-cyan-300">{broker.referral_code}</span>
          </button>
        )}
        <button
          onClick={openBroker}
          className="mt-4 w-full rounded-xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-4 py-3 text-sm font-bold text-white"
        >
          Open {broker.name} Account ↗
        </button>
        <button onClick={dismiss} className="mt-3 w-full text-xs text-muted-foreground hover:text-foreground">
          Maybe later
        </button>
      </div>
    </div>
  );
}

/* ================= marquee ================= */

const MARQUEE_ITEMS = [
  "XAUUSD",
  "EURUSD",
  "GBPJPY",
  "NAS100",
  "BTCUSD",
  "ETHUSD",
  "Smart Money Concepts",
  "Liquidity Sweep",
  "Order Block",
  "Break-even Workflow",
  "Re-entry Scanner",
  "Mentor Notes",
];

function AuraMarquee() {
  const items = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  return (
    <div className="relative overflow-hidden border-y border-white/10 bg-white/[0.02] py-3">
      <div className="aurora-marquee gap-8">
        {items.map((item, i) => (
          <span key={i} className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ================= shared ================= */

function Section({
  children,
  title,
  subtitle,
  id,
}: {
  children: ReactNode;
  title: string;
  subtitle: string;
  id?: string;
}) {
  return (
    <section id={id} className="relative py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <div className="mx-auto mb-14 max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              <Sparkles className="h-3 w-3" /> Eazy X Capital
            </span>
            <h2 className="font-aurora mt-5 text-3xl font-bold tracking-tight sm:text-5xl">{title}</h2>
            <p className="mt-4 text-sm text-muted-foreground sm:text-base">{subtitle}</p>
          </div>
        </Reveal>
        {children}
      </div>
    </section>
  );
}

/* ================= hero ================= */

function Hero() {
  return (
    <section className="relative overflow-hidden px-4 pb-12 pt-20 sm:pt-28">
      <div className="mx-auto max-w-4xl text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-muted-foreground backdrop-blur"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 animate-pulse" />
          AI Chart Scanner · Built on the Eazy X Capital strategy vault
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="font-aurora mt-6 text-[2.7rem] font-extrabold leading-[1.04] tracking-tight sm:text-6xl md:text-7xl"
        >
          Trade Smarter.
          <br />
          <span className="aurora-text">On Autopilot.</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="mx-auto mt-5 max-w-2xl text-sm text-muted-foreground sm:text-base"
        >
          Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. Eazy X Capital reads it
          through the Eazy X Capital strategy vault and returns a full trading plan in seconds.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="mt-8 flex flex-wrap justify-center gap-3"
        >
          <MagneticButton>
            <Link
              to="/auth"
              className="aurora-glow inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-6 py-3 text-sm font-bold text-white transition hover:opacity-90"
            >
              Get Started Today <ArrowRight className="h-4 w-4" />
            </Link>
          </MagneticButton>
          <MagneticButton strength={0.2}>
            <a
              href="#how"
              className="aurora-glass inline-flex rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-foreground transition hover:border-cyan-400/50"
            >
              See How It Works
            </a>
          </MagneticButton>
        </motion.div>
      </div>

      {/* Terminal mock */}
      <Reveal delay={120}>
        <div className="aurora-glass mx-auto mt-16 max-w-3xl overflow-hidden rounded-2xl">
          <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-400/70" />
            <span className="ml-3 font-mono text-[11px] text-muted-foreground">eazyxcapital · live-scan</span>
          </div>
          <pre className="mono overflow-x-auto p-4 text-left text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
            {`# Chart screenshot  →  Eazy X Capital strategy match
POST /api/analyze
{ "images": [ "chart.png" ], "mode": "auto" }

# → structured trade plan
{ "pair": "XAUUSD", "tf": "H1", "verdict": "BUY_AFTER_RETEST",
  "entry": 2387.40, "sl": 2381.20, "tp": [2394, 2402, 2410],
  `}
            <span className="text-cyan-300">{`"confidence"`}</span>
            {`: 87 }`}
            <span className="aurora-caret text-cyan-400">▋</span>
          </pre>
        </div>
      </Reveal>

      {/* Stats */}
      <Reveal delay={200}>
        <div className="aurora-glass mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-px overflow-hidden rounded-2xl sm:grid-cols-4">
          {[
            { v: "18+", l: "Vault strategies" },
            { v: "5", l: "Trading plans" },
            { v: "24/7", l: "AI availability" },
            { v: "All", l: "Markets covered" },
          ].map((s) => (
            <div key={s.l} className="bg-white/[0.02] px-4 py-6 text-center">
              <div className="font-aurora text-3xl font-extrabold text-white sm:text-4xl">{s.v}</div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                {s.l}
              </div>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

/* ================= why ================= */

const FEATURES = [
  { i: ScanLine, t: "Multi-chart Scanner", d: "Upload up to 10 charts at once. Pair, timeframe and mode are auto-detected — no manual toggles." },
  { i: Brain, t: "Strategy Vault", d: "Every scan runs strictly through the Eazy X Capital strategy vault. Zero generic AI opinions." },
  { i: LineChart, t: "Structured Trade Plans", d: "Entry, stop, TP1/TP2/TP3 and every confluence — copy-ready with one tap." },
  { i: Zap, t: "Progress Tracking", d: "Re-upload the same setup later. The AI tracks your trade instead of stacking new entries." },
  { i: ShieldCheck, t: "Secure Accounts", d: "Create an account and access the scanner immediately while your history stays tied to your login." },
  { i: Clock, t: "Trading Modes", d: "Scalping (M1–M5), Day (M15–H1), Swing (H4+). Auto-picked from the chart you upload." },
];

function Why() {
  return (
    <Section
      title="Everything you need to trade smarter"
      subtitle="Built for serious traders who need pro-grade tools and rock-solid uptime."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, idx) => {
          const Icon = f.i;
          return (
            <Reveal key={f.t} delay={idx * 70}>
              <div className="aurora-glass hover-lift group h-full rounded-2xl p-6">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-cyan-500/20 via-sky-600/20 to-blue-700/20 text-cyan-300 ring-1 ring-white/10">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-5 font-aurora text-lg font-bold">{f.t}</div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.d}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

/* ================= products ================= */

function Products() {
  return (
    <Section
      id="products"
      title="Two products. One membership."
      subtitle="Scan your own charts, or follow the desk. Take one, or take both."
    >
      <div className="grid gap-5 lg:grid-cols-2">
        {/* AI Scanner */}
        <Reveal>
          <div id="ai-scanner" className="aurora-glass hover-lift relative overflow-hidden rounded-3xl p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              <ScanLine className="h-3.5 w-3.5" /> AI Chart Scanner
            </div>
            <h3 className="font-aurora mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              Upload a chart. Get a full trade plan.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Pair, timeframe and trading mode are detected automatically, then the chart is graded
              against every strategy in the vault — with entries, stops, targets and a confluence
              count you can act on.
            </p>

            <div className="aurora-glass mt-6 rounded-2xl p-4">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="mono">XAUUSD · H1 · Day trade</span>
                <span className="rounded-full bg-gradient-to-r from-cyan-500/30 to-blue-700/30 px-2 py-0.5 font-bold text-cyan-200">
                  Grade A+
                </span>
              </div>
              <div className="mt-3 font-aurora text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-400">
                BUY NOW
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                {[["Entry 1", "2387.40"], ["Stop loss", "2381.20"], ["TP1", "2394.00"], ["TP2", "2402.60"]].map(
                  ([label, value]) => (
                    <div key={label} className="rounded-lg border border-white/10 px-2 py-1.5">
                      <div className="text-muted-foreground">{label}</div>
                      <div className="font-bold">{value}</div>
                    </div>
                  ),
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <MagneticButton>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90"
                >
                  Start Free Trial <ArrowRight className="h-4 w-4" />
                </Link>
              </MagneticButton>
              <MagneticButton strength={0.2}>
                <Link
                  to="/subscribe"
                  className="aurora-glass inline-flex rounded-xl border border-white/15 px-5 py-2.5 text-sm font-bold transition hover:border-cyan-400/50"
                >
                  View Scanner Plans
                </Link>
              </MagneticButton>
            </div>
          </div>
        </Reveal>

        {/* Signals */}
        <Reveal delay={120}>
          <div id="trading-signals" className="aurora-glass hover-lift relative overflow-hidden rounded-3xl p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              <Zap className="h-3.5 w-3.5" /> Pro Signals Desk
            </div>
            <h3 className="font-aurora mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              The Eazy X Capital signals desk. Straight to your device.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Follow our internal desk as we trade the same vault strategies. Get instant updates
              for entries, targets hit, and stop management.
            </p>

            <div className="mt-6 space-y-3">
              {[
                { p: "XAUUSD", d: "BUY", e: "2412.50", s: "Active" },
                { p: "EURUSD", d: "SELL", e: "1.0845", s: "TP1 Hit" },
              ].map((sig) => (
                <div
                  key={sig.p}
                  className="aurora-glass flex items-center justify-between rounded-xl px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`grid h-9 w-9 place-items-center rounded-lg ${sig.d === "BUY" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}
                    >
                      <Zap className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black">{sig.p} · {sig.d}</div>
                      <div className="text-[10px] text-muted-foreground">Entry: {sig.e}</div>
                    </div>
                  </div>
                  <div className="rounded-full bg-gradient-to-r from-cyan-500/20 to-blue-700/20 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                    {sig.s}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <MagneticButton>
                <Link
                  to="/subscribe"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90"
                >
                  Get Signals $11/mo <ArrowRight className="h-4 w-4" />
                </Link>
              </MagneticButton>
              <MagneticButton strength={0.2}>
                <Link
                  to="/auth"
                  className="aurora-glass inline-flex rounded-xl border border-white/15 px-5 py-2.5 text-sm font-bold transition hover:border-cyan-400/50"
                >
                  Try Free First
                </Link>
              </MagneticButton>
            </div>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

/* ================= how it works ================= */

const STEPS = [
  { n: "01", t: "Upload", d: "Drop any chart screenshot. We auto-detect pair, timeframe and trading style." },
  { n: "02", t: "Scan", d: "The AI grades your chart against every strategy in the Eazy X Capital vault." },
  { n: "03", t: "Plan", d: "Get entry, stop loss, TP1/TP2/TP3, grade and a full confluence breakdown." },
  { n: "04", t: "Trade", d: "Copy the levels to your broker, or follow our Signals desk for live setups." },
];

function HowItWorks() {
  return (
    <Section id="how" title="How it works" subtitle="From screenshot to trade plan in 30 seconds.">
      <div className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="pointer-events-none absolute left-0 right-0 top-10 hidden h-px bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent lg:block" />
        {STEPS.map((step, idx) => (
          <Reveal key={step.n} delay={idx * 90}>
            <div className="aurora-glass hover-lift relative h-full rounded-2xl p-6">
              <div className="font-aurora text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-cyan-400 to-blue-500">
                {step.n}
              </div>
              <h4 className="mt-2 text-lg font-bold">{step.t}</h4>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

/* ================= testimonials (dynamic) ================= */

function Testimonials() {
  const [list, setList] = useState<
    Array<{ id: string; display_name: string; plan_label: string; comment: string; country_name?: string; rating: number }>
  >([]);
  useEffect(() => {
    fetch("/api/testimonials")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setList((d?.testimonials ?? []).slice(0, 6)))
      .catch(() => {});
  }, []);
  if (!list.length) return null;
  return (
    <Section title="Trader love" subtitle="Real reviews from the Eazy X Capital community — posted instantly.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t, idx) => (
          <Reveal key={t.id} delay={idx * 70}>
            <div className="aurora-glass rounded-2xl p-5">
              <Quote className="h-5 w-5 text-cyan-400/50" />
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t.comment}</p>
              <div className="mt-4 flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-cyan-500/20 to-blue-700/20 font-bold text-cyan-300 text-xs">
                  {(t.display_name || "U")[0]}
                </div>
                <div>
                  <div className="text-xs font-bold">{t.display_name || "Eazy X Capital user"}</div>
                  <div className="text-[10px] text-muted-foreground">{t.plan_label || "Member"}</div>
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

/* ================= faq ================= */

const FAQS = [
  { q: "How does the free trial work?", a: "Every new account gets a 3-day free trial. You can scan up to 5 charts per day and see the full strategy vault in action. No credit card required." },
  { q: "Is the AI 100% accurate?", a: "No AI is perfect. Eazy X Capital gives you a structured, confluence-based trade plan — not a guarantee. Always use your own risk management and never risk more than you can afford to lose." },
  { q: "What markets does the scanner cover?", a: "Forex, Gold (XAUUSD), Indices, Crypto and major Stocks. The engine auto-detects the pair and timeframe from your screenshot." },
  { q: "How do the signals work?", a: "Our internal desk publishes live setups using the same 18+ strategy vault. Signals members get instant in-app updates for entry, take-profit and stop-loss management." },
  { q: "Can I cancel anytime?", a: "Yes. Monthly plans can be cancelled at any time through your billing page. Your access stays active until the end of the current billing period." },
  { q: "What payment methods do you accept?", a: "We accept all major cards and local payment methods through Paystack. All prices are in USD." },
];

function Faq() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Section id="faq" title="Frequently Asked Questions" subtitle="Everything you need to know before starting.">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl">
        {FAQS.map((f, idx) => {
          const isOpen = open === f.q;
          return (
            <Reveal key={f.q} delay={idx * 40}>
              <div className="aurora-glass border-b border-white/10 last:border-b-0">
                <button
                  onClick={() => setOpen(isOpen ? null : f.q)}
                  className="flex w-full items-center justify-between p-4 text-left"
                >
                  <span className="font-aurora text-sm font-semibold sm:text-base">{f.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <p className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}

/* ================= brokers (dynamic) ================= */

function Brokers() {
  const [brokers, setBrokers] = useState<Broker[]>([]);
  useEffect(() => {
    fetch("/api/admin-settings?brokers=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBrokers((d?.brokers ?? []).slice(0, 3)))
      .catch(() => {});
  }, []);
  if (!brokers.length) return null;
  return (
    <Section title="Recommended brokers" subtitle="Trusted partners we use ourselves.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {brokers.map((b, idx) => (
          <Reveal key={b.id} delay={idx * 80}>
            <div className="aurora-glass rounded-2xl p-5">
              <div className="flex items-center gap-3">
                {b.logo_url ? (
                  <img src={b.logo_url} alt={b.name} className="h-12 w-12 rounded-xl object-cover" />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-700/20 font-black text-cyan-300">
                    {b.name[0]}
                  </div>
                )}
                <div className="font-aurora text-lg font-bold">{b.name}</div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{b.description}</p>
              <div className="mt-4 flex gap-2">
                <a
                  href={b.referral_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-4 py-2 text-xs font-bold text-white"
                >
                  Open Account <ArrowRight className="h-3 w-3" />
                </a>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

/* ================= pricing ================= */

const PLANS = [
  { code: "free_trial", name: "Free Trial", price: "$0", period: "for 3 days", features: ["5 scans/day", "All 18+ strategies", "No card required"], cta: "Start Trial" },
  { code: "scanner", name: "Scan Pack", price: "$20", period: "one-time", features: ["5 scan credits", "Never expires", "Full vault access"], cta: "Buy Scan Pack" },
  { code: "signals", name: "Signals", price: "$11", period: "/month", features: ["Live signal desk", "Entry/SL/TP updates", "In-app notifications"], cta: "Get Signals", popular: true },
  { code: "pro", name: "Pro", price: "$45", period: "/month", features: ["Unlimited scans", "Signals included", "Priority analysis"], cta: "Go Pro" },
  { code: "elite", name: "Elite", price: "$199", period: "/month", features: ["Everything in Pro", "Mentor notes", "Re-entry mode", "VIP support"], cta: "Go Elite" },
];

function Pricing() {
  return (
    <section id="pricing" className="relative py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal>
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              <Sparkles className="h-3 w-3" /> Pricing
            </span>
            <h2 className="font-aurora mt-5 text-3xl font-bold tracking-tight sm:text-5xl">Choose your plan.</h2>
            <p className="mt-4 text-sm text-muted-foreground sm:text-base">
              All prices in USD. Start with the free trial, or pick the exact access you need today.
            </p>
          </div>
        </Reveal>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PLANS.map((plan, idx) => (
            <Reveal key={plan.code} delay={idx * 70}>
              <div
                className={`relative flex h-full flex-col rounded-3xl p-5 transition ${
                  plan.popular
                    ? "aurora-glass border-cyan-400/50 shadow-[0_0_60px_-18px_rgba(0,240,255,0.4)]"
                    : "aurora-glass hover-lift"
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
                    Most Popular
                  </div>
                )}
                <div className="font-aurora text-lg font-bold">{plan.name}</div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-aurora text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-400">
                    {plan.price}
                  </span>
                  <span className="text-xs text-muted-foreground">{plan.period}</span>
                </div>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to={plan.code === "free_trial" ? "/auth" : "/subscribe"}
                  search={plan.code === "free_trial" ? {} : { plan: plan.code }}
                  className={`mt-5 w-full rounded-xl py-2.5 text-center text-xs font-bold transition ${
                    plan.popular
                      ? "bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 text-white hover:opacity-90"
                      : "border border-white/15 hover:border-cyan-400/50 hover:bg-white/5"
                  }`}
                >
                  {plan.cta}
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================= final cta ================= */

function FinalCta() {
  return (
    <section className="relative px-4 py-20 sm:py-28">
      <Reveal>
        <div className="aurora-glass mx-auto max-w-3xl rounded-3xl p-10 text-center">
          <h2 className="font-aurora text-3xl font-extrabold tracking-tight sm:text-4xl">
            Ready to scan your first chart?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm text-muted-foreground sm:text-base">
            Start your free trial in seconds — no credit card required. Upload a chart and get a
            full Eazy X Capital trade plan before you blink.
          </p>
          <div className="mt-8 flex justify-center">
            <MagneticButton>
              <Link
                to="/auth"
                className="aurora-glow inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 px-7 py-3.5 text-sm font-bold text-white transition hover:opacity-90"
              >
                Get Started Today <ArrowRight className="h-4 w-4" />
              </Link>
            </MagneticButton>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ================= page ================= */

export function AuroraLanding() {
  return (
    <div className="relative isolate">
      <AuroraBackground />
      <PublicAnnouncementPopup />
      <RecommendedBrokerPopup />
      <Hero />
      <AuraMarquee />
      <LiveMarkets />
      <Why />
      <Products />
      <HowItWorks />
      <Testimonials />
      <Faq />
      <Brokers />
      <Pricing />
      <FinalCta />
    </div>
  );
}
