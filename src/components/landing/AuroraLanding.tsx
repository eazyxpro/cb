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
} from "lucide-react";
import { Reveal, MagneticButton } from "./AuroraFX";
import { TickerTape, LiveMarketChart } from "./TradingViewWidgets";
import { Frame, SectionHead } from "./ConsolePanel";

/* ============================================================================
   Monolithic Console — Eazy X Capital public landing page.
   Black canvas, cyan-framed bracketed panels, real TradingView data.
   ========================================================================== */

/* ----------------------------- popups (behavior unchanged) ----------------------------- */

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
        if (first && localStorage.getItem(`eazyxcapital-announcement-${first.id}`) !== "1") {
          setAnnouncement(first);
          setOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!open || !announcement) return null;
  const dismiss = () => {
    localStorage.setItem(`eazyxcapital-announcement-${announcement.id}`, "1");
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/85 px-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <Frame padded={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-cyan-400/30 bg-[#0a0a0a] px-6 py-3">
            <div className="mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-400">
              // official update
            </div>
            <button
              onClick={dismiss}
              className="text-lg text-neutral-400 transition hover:text-white"
              aria-label="Close"
            >
              ×
            </button>
          </div>
          <div className="p-6 sm:p-8">
            <h3 className="font-aurora text-2xl font-bold leading-tight">{announcement.title}</h3>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-neutral-400">{announcement.body}</p>
            <button
              onClick={dismiss}
              className="mt-6 w-full bg-cyan-400 py-3 text-sm font-bold uppercase tracking-widest text-black transition hover:bg-cyan-300"
            >
              Acknowledge
            </button>
          </div>
        </Frame>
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
  const features = [broker.feature_1, broker.feature_2, broker.feature_3].filter(Boolean) as string[];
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
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/75 px-4 backdrop-blur-sm">
      <Frame padded={false} className="w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between border-b border-cyan-400/30 px-5 py-3">
          <div className="mono text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-400">// recommended broker</div>
          <button onClick={dismiss} className="text-base text-neutral-400 hover:text-white" aria-label="Close">
            ×
          </button>
        </div>
        <div className="p-6">
          <div className="flex items-center gap-3">
            {broker.logo_url ? (
              <img src={broker.logo_url} alt="" className="h-12 w-12 object-cover" />
            ) : (
              <div className="grid h-12 w-12 place-items-center border-2 border-cyan-400/40 bg-[#0a0a0a] font-black text-cyan-400">
                {broker.name[0]}
              </div>
            )}
            <div>
              <h3 className="font-aurora text-xl font-bold">{broker.name}</h3>
              <p className="text-xs text-neutral-400">Officially recommended by Eazy X Capital</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-neutral-400">{broker.description}</p>
          {features.length > 0 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {features.map((feature) => (
                <div key={feature} className="border border-white/15 px-2 py-2 text-center text-[11px]">
                  {feature}
                </div>
              ))}
            </div>
          )}
          {broker.referral_code && (
            <button
              onClick={copyCode}
              className="mt-4 w-full border border-white/15 px-3 py-2 text-xs text-neutral-400 hover:text-cyan-400"
            >
              Copy partner code: <span className="mono text-cyan-400">{broker.referral_code}</span>
            </button>
          )}
          <button onClick={openBroker} className="mt-4 w-full bg-cyan-400 px-4 py-3 text-sm font-bold text-black">
            Open {broker.name} Account ↗
          </button>
          <button onClick={dismiss} className="mt-3 w-full text-xs text-neutral-500 hover:text-white">
            Maybe later
          </button>
        </div>
      </Frame>
    </div>
  );
}

/* ----------------------------- hero ----------------------------- */

const STATS = [
  { v: "18+", l: "Vault strategies" },
  { v: "5", l: "Trading plans" },
  { v: "24/7", l: "AI availability" },
  { v: "All", l: "Markets covered" },
];

function Hero() {
  return (
    <section className="relative px-4 pt-16 sm:pt-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
        <Reveal>
          <div>
            <div className="inline-flex items-center gap-2 border border-cyan-400/40 bg-[#0a0a0a]/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-cyan-400">
              <span className="h-1.5 w-1.5 bg-cyan-400 animate-pulse" />
              AI Chart Scanner
            </div>
            <h1 className="font-aurora mt-5 text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl">
              Trade Smarter.
              <br />
              <span className="text-cyan-400">On Autopilot.</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm text-neutral-400 sm:text-base">
              Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. Eazy X Capital reads it
              through the Eazy X Capital strategy vault and returns a full trading plan in seconds.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <MagneticButton>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 bg-cyan-400 px-6 py-3 text-sm font-bold uppercase tracking-wide text-black transition hover:bg-cyan-300"
                >
                  Get Started Today <ArrowRight className="h-4 w-4" />
                </Link>
              </MagneticButton>
              <a href="#how" className="group inline-flex items-center gap-1 text-sm font-semibold text-neutral-300 hover:text-cyan-400">
                See How It Works
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </a>
            </div>
          </div>
        </Reveal>

        <Reveal delay={140}>
          <Frame padded={false} className="overflow-hidden">
            <div className="flex items-center gap-1.5 border-b border-cyan-400/30 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400/70" />
              <span className="mono ml-3 text-[11px] text-neutral-500">eazyxcapital · live-scan</span>
            </div>
            <pre className="mono overflow-x-auto p-4 text-left text-[11px] leading-relaxed text-neutral-400 sm:text-xs">
              {`# Chart screenshot  →  Eazy X Capital strategy match
POST /api/analyze
{ "images": [ "chart.png" ], "mode": "auto" }

# → structured trade plan
{ "pair": "XAUUSD", "tf": "H1", "verdict": "BUY_AFTER_RETEST",
  "entry": 2387.40, "sl": 2381.20, "tp": [2394, 2402, 2410],
  `}
              <span className="text-cyan-400">{`"confidence"`}</span>
              {`: 87 }`}
              <span className="aurora-caret text-cyan-400">▋</span>
            </pre>
          </Frame>
        </Reveal>
      </div>

      {/* Stats keypad row */}
      <Reveal delay={120}>
        <div className="mx-auto mt-12 max-w-6xl">
          <Frame padded={false}>
            <div className="grid grid-cols-2 sm:grid-cols-4">
              {STATS.map((s, i) => (
                <div
                  key={s.l}
                  className={`px-4 py-6 text-center ${i > 0 ? "border-t-2 border-cyan-400/20 sm:border-l-2 sm:border-t-0" : ""} ${i === 2 ? "border-t-2 sm:border-t-0" : ""}`}
                >
                  <div className="font-aurora text-3xl font-bold text-cyan-400 sm:text-4xl">{s.v}</div>
                  <div className="mono mt-1 text-[10px] font-semibold uppercase tracking-widest text-neutral-500">
                    {s.l}
                  </div>
                </div>
              ))}
            </div>
          </Frame>
        </div>
      </Reveal>
    </section>
  );
}

/* ----------------------------- why ----------------------------- */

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
    <section className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead
          label="platform / features"
          title="Everything you need to trade smarter"
          subtitle="Built for serious traders who need pro-grade tools and rock-solid uptime."
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => {
            const Icon = f.i;
            return (
              <Reveal key={f.t} delay={i * 70}>
                <Frame className="h-full">
                  <div className="grid h-11 w-11 place-items-center border-2 border-cyan-400/40 text-cyan-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="font-aurora mt-4 text-lg font-bold">{f.t}</div>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{f.d}</p>
                </Frame>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- products ----------------------------- */

function Products() {
  return (
    <section id="products" className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead label="products" title="Two products. One membership." subtitle="Scan your own charts, or follow the desk. Take one, or take both." />
        <div className="grid gap-5 lg:grid-cols-2">
          <Reveal>
            <Frame id="ai-scanner" className="h-full">
              <div className="mono inline-flex items-center gap-2 border-2 border-cyan-400/40 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-cyan-400">
                <ScanLine className="h-3.5 w-3.5" /> AI Chart Scanner
              </div>
              <h3 className="font-aurora mt-4 text-2xl font-bold tracking-tight">Upload a chart. Get a full trade plan.</h3>
              <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                Pair, timeframe and trading mode are detected automatically, then the chart is graded against
                every strategy in the vault.
              </p>
              <div className="mt-5 border border-white/15 bg-black p-3">
                <div className="flex items-center justify-between text-[11px] text-neutral-500">
                  <span className="mono">XAUUSD · H1 · Day trade</span>
                  <span className="border border-cyan-400/50 px-2 py-0.5 font-bold text-cyan-400">Grade A+</span>
                </div>
                <div className="mt-2 font-aurora text-xl font-bold text-cyan-400">BUY NOW</div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                  {[["Entry 1", "2387.40"], ["Stop loss", "2381.20"], ["TP1", "2394.00"], ["TP2", "2402.60"]].map(([label, value]) => (
                    <div key={label} className="border border-white/15 px-2 py-1.5">
                      <div className="text-neutral-500">{label}</div>
                      <div className="font-semibold">{value}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <MagneticButton>
                  <Link to="/auth" className="inline-flex items-center gap-2 bg-cyan-400 px-5 py-2.5 text-sm font-bold text-black transition hover:bg-cyan-300">
                    Start Free Trial <ArrowRight className="h-4 w-4" />
                  </Link>
                </MagneticButton>
                <Link to="/subscribe" className="inline-flex border-2 border-white/20 px-5 py-2.5 text-sm font-bold transition hover:border-cyan-400/60">
                  View Scanner Plans
                </Link>
              </div>
            </Frame>
          </Reveal>

          <Reveal delay={120}>
            <Frame id="trading-signals" className="h-full">
              <div className="mono inline-flex items-center gap-2 border-2 border-cyan-400/40 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-cyan-400">
                <Zap className="h-3.5 w-3.5" /> Pro Signals Desk
              </div>
              <h3 className="font-aurora mt-4 text-2xl font-bold tracking-tight">
                The Eazy X Capital signals desk. Straight to your device.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-neutral-400">
                Follow our internal desk as we trade the same vault strategies. Instant updates for entries,
                targets hit, and stop management.
              </p>
              <div className="mt-5 space-y-2">
                {[
                  { p: "XAUUSD", d: "BUY", e: "2412.50", s: "Active" },
                  { p: "EURUSD", d: "SELL", e: "1.0845", s: "TP1 Hit" },
                ].map((sig) => (
                  <div key={sig.p} className="flex items-center justify-between border border-white/15 bg-black px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className={`grid h-9 w-9 place-items-center border-2 ${sig.d === "BUY" ? "border-emerald-400/50 text-emerald-400" : "border-rose-400/50 text-rose-400"}`}>
                        <Zap className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold">{sig.p} · {sig.d}</div>
                        <div className="text-[10px] text-neutral-500">Entry: {sig.e}</div>
                      </div>
                    </div>
                    <div className="border border-cyan-400/40 px-2 py-0.5 text-[10px] font-bold text-cyan-400">{sig.s}</div>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <MagneticButton>
                  <Link to="/subscribe" className="inline-flex items-center gap-2 bg-cyan-400 px-5 py-2.5 text-sm font-bold text-black transition hover:bg-cyan-300">
                    Get Signals $11/mo <ArrowRight className="h-4 w-4" />
                  </Link>
                </MagneticButton>
                <Link to="/auth" className="inline-flex border-2 border-white/20 px-5 py-2.5 text-sm font-bold transition hover:border-cyan-400/60">
                  Try Free First
                </Link>
              </div>
            </Frame>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- how ----------------------------- */

const STEPS = [
  { n: "01", t: "Upload", d: "Drop any chart screenshot. We auto-detect pair, timeframe and trading style." },
  { n: "02", t: "Scan", d: "The AI grades your chart against every strategy in the Eazy X Capital vault." },
  { n: "03", t: "Plan", d: "Get entry, stop loss, TP1/TP2/TP3, grade and a full confluence breakdown." },
  { n: "04", t: "Trade", d: "Copy the levels to your broker, or follow our Signals desk for live setups." },
];

function HowItWorks() {
  return (
    <section id="how" className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead label="workflow" title="How it works" subtitle="From screenshot to trade plan in 30 seconds." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <Reveal key={step.n} delay={i * 80}>
              <div className="relative h-full">
                <Frame className="h-full">
                  <div className="font-aurora text-4xl font-bold text-cyan-400/30">{step.n}</div>
                  <h4 className="mt-2 text-lg font-bold">{step.t}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{step.d}</p>
                </Frame>
                {i < STEPS.length - 1 && (
                  <ArrowRight className="absolute -right-2 top-1/2 hidden h-5 w-5 -translate-y-1/2 text-cyan-400/40 lg:block" />
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- testimonials (dynamic) ----------------------------- */

function Testimonials() {
  const [list, setList] = useState<
    Array<{ id: string; display_name: string; plan_label: string; comment: string; rating: number }>
  >([]);
  useEffect(() => {
    fetch("/api/testimonials")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setList((d?.testimonials ?? []).slice(0, 6)))
      .catch(() => {});
  }, []);
  if (!list.length) return null;
  return (
    <section className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead label="social proof" title="Trader love" subtitle="Real reviews from the Eazy X Capital community — posted instantly." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t, i) => (
            <Reveal key={t.id} delay={i * 70}>
              <Frame className="h-full">
                <Quote className="h-5 w-5 text-cyan-400/40" />
                <p className="mt-3 text-sm leading-relaxed text-neutral-400">{t.comment}</p>
                <div className="mt-4 flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center border-2 border-cyan-400/40 font-bold text-cyan-400 text-xs">
                    {(t.display_name || "U")[0]}
                  </div>
                  <div>
                    <div className="text-xs font-bold">{t.display_name || "Eazy X Capital user"}</div>
                    <div className="text-[10px] text-neutral-500">{t.plan_label || "Member"}</div>
                  </div>
                </div>
              </Frame>
            </Reveal>
          ))}
        </div>
        <div className="mt-6 flex justify-center gap-2">
          {list.slice(0, 5).map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 ${i === 0 ? "bg-cyan-400" : "bg-white/20"}`} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- brokers (dynamic) ----------------------------- */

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
    <section className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead label="partners" title="Recommended brokers" subtitle="Trusted partners we use ourselves." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brokers.map((b, i) => (
            <Reveal key={b.id} delay={i * 80}>
              <Frame className="h-full">
                <div className="flex items-center gap-3">
                  {b.logo_url ? (
                    <img src={b.logo_url} alt={b.name} className="h-12 w-12 object-cover" />
                  ) : (
                    <div className="grid h-12 w-12 place-items-center border-2 border-cyan-400/40 font-black text-cyan-400">
                      {b.name[0]}
                    </div>
                  )}
                  <div className="font-aurora text-lg font-bold">{b.name}</div>
                </div>
                <p className="mt-3 text-sm text-neutral-400">{b.description}</p>
                <a
                  href={b.referral_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 bg-cyan-400 px-4 py-2 text-xs font-bold text-black"
                >
                  Open Account <ArrowRight className="h-3 w-3" />
                </a>
              </Frame>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- faq ----------------------------- */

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
    <section id="faq" className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHead label="questions" title="Frequently Asked Questions" subtitle="Everything you need to know before starting." />
        <div className="space-y-2">
          {FAQS.map((f, i) => {
            const isOpen = open === f.q;
            return (
              <Reveal key={f.q} delay={i * 40}>
                <Frame padded={false}>
                  <button onClick={() => setOpen(isOpen ? null : f.q)} className="flex w-full items-center justify-between px-4 py-4 text-left">
                    <span className="font-aurora text-sm font-semibold sm:text-base">{f.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-cyan-400 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  <AnimatePresence>
                    {isOpen && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                        <p className="px-4 pb-4 text-sm leading-relaxed text-neutral-400">{f.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Frame>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- pricing ----------------------------- */

const PLANS = [
  { code: "free_trial", name: "Free Trial", price: "$0", period: "for 3 days", features: ["5 scans/day", "All 18+ strategies", "No card required"], cta: "Start Trial" },
  { code: "scanner", name: "Scan Pack", price: "$20", period: "one-time", features: ["5 scan credits", "Never expires", "Full vault access"], cta: "Buy Scan Pack" },
  { code: "signals", name: "Signals", price: "$11", period: "/month", features: ["Live signal desk", "Entry/SL/TP updates", "In-app notifications"], cta: "Get Signals", popular: true },
  { code: "pro", name: "Pro", price: "$45", period: "/month", features: ["Unlimited scans", "Signals included", "Priority analysis"], cta: "Go Pro" },
  { code: "elite", name: "Elite", price: "$199", period: "/month", features: ["Everything in Pro", "Mentor notes", "Re-entry mode", "VIP support"], cta: "Go Elite" },
];

function Pricing() {
  return (
    <section id="pricing" className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHead label="pricing" title="Choose your plan." subtitle="All prices in USD. Start with the free trial, or pick the exact access you need today." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PLANS.map((plan, i) => (
            <Reveal key={plan.code} delay={i * 60}>
              <Frame tone={plan.popular ? "cyan" : "muted"} className="flex h-full flex-col">
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-cyan-400 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-black">
                    Most Popular
                  </div>
                )}
                <div className="font-aurora text-lg font-bold">{plan.name}</div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-aurora text-3xl font-bold text-cyan-400">{plan.price}</span>
                  <span className="text-xs text-neutral-500">{plan.period}</span>
                </div>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-neutral-400">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to={plan.code === "free_trial" ? "/auth" : "/subscribe"}
                  search={plan.code === "free_trial" ? {} : { plan: plan.code }}
                  className={`mt-5 w-full py-2.5 text-center text-xs font-bold transition ${
                    plan.popular ? "bg-cyan-400 text-black hover:bg-cyan-300" : "border-2 border-white/20 text-white hover:border-cyan-400/60"
                  }`}
                >
                  {plan.cta}
                </Link>
              </Frame>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- final cta ----------------------------- */

function FinalCta() {
  return (
    <section className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-3xl">
        <Reveal>
          <Frame className="text-center">
            <h2 className="font-aurora text-3xl font-bold tracking-tight sm:text-4xl">Ready to scan your first chart?</h2>
            <p className="mx-auto mt-4 max-w-xl text-sm text-neutral-400 sm:text-base">
              Start your free trial in seconds — no credit card required. Upload a chart and get a full
              Eazy X Capital trade plan before you blink.
            </p>
            <div className="mt-8 flex justify-center">
              <MagneticButton>
                <Link to="/auth" className="inline-flex items-center gap-2 bg-cyan-400 px-7 py-3.5 text-sm font-bold uppercase tracking-wide text-black transition hover:bg-cyan-300">
                  Get Started Today <ArrowRight className="h-4 w-4" />
                </Link>
              </MagneticButton>
            </div>
          </Frame>
        </Reveal>
      </div>
    </section>
  );
}

/* ================= page ================= */

export function AuroraLanding() {
  return (
    <div className="relative isolate min-h-screen bg-black text-white">
      <div aria-hidden className="console-grid pointer-events-none fixed inset-0 -z-10" />
      <PublicAnnouncementPopup />
      <RecommendedBrokerPopup />

      <Hero />
      <TickerTape />
      <LiveMarketChart />
      <Why />
      <Products />
      <Testimonials />
      <HowItWorks />
      <Brokers />
      <Faq />
      <Pricing />
      <FinalCta />
    </div>
  );
}
