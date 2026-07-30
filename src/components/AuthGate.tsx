import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Instagram,
  Facebook,
  Youtube,
  Music2,
  Twitter,
  ScanLine,
  Brain,
  ShieldCheck,
  Zap,
  Clock,
  LineChart,
  ChevronDown,
  CheckCircle2,
  Quote,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";


type Status = "loading" | "anon" | "approved";

export async function authHeaders(): Promise<Record<string, string>> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const accessToken = data.session?.access_token;
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export function useAuthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!userData.user) {
          setStatus("anon");
          setUserId(null);
          setEmail(null);
          return;
        }
        setUserId(userData.user.id);
        setEmail(userData.user.email ?? null);
        if (cancelled) return;
        setStatus("approved");
      } catch (e) {
        if (cancelled) return;
        console.error("[Auth] Supabase client misconfigured:", (e as Error).message);
        setStatus("anon");
      }
    }
    void check();
    let unsubscribe: (() => void) | undefined;
    try {
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          void check();
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    } catch (e) {
      console.error("[Auth] Supabase auth listener unavailable:", (e as Error).message);
    }
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return { status, userId, email };
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuthStatus();

  if (status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (status === "anon") return <LandingPage />;

  return <>{children}</>;
}

/* ---------------- Landing ---------------- */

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
        className="relative w-full max-w-md overflow-hidden rounded-[2.5rem] border border-primary/30 bg-black shadow-[0_0_100px_-20px_rgba(var(--primary-rgb),0.5)]"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-primary/10 to-transparent pointer-events-none" />
        <button
          onClick={dismiss}
          className="absolute right-6 top-6 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/5 text-xl text-muted-foreground hover:bg-white/10 hover:text-white transition"
          aria-label="Close"
        >
          ×
        </button>
        
        <div className="p-8 sm:p-10">
          <div className="flex items-center gap-3">
            <img src="/eazyxpro-logo.png" alt="EazyXPro" className="h-8 w-8 object-contain" />
            <div className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
              Official Update
            </div>
          </div>

          <h3 className="mt-6 text-2xl font-black leading-tight sm:text-3xl">
            {announcement.title}
          </h3>
          <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground sm:text-base">
            {announcement.body}
          </p>

          <button
            onClick={dismiss}
            className="glow-primary mt-8 w-full rounded-2xl bg-primary py-4 text-sm font-black uppercase tracking-widest text-primary-foreground transition hover:opacity-90"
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
      <div className="relative w-full max-w-md rounded-3xl border border-primary/30 bg-black p-6 shadow-[0_0_80px_-20px] shadow-primary/60">
        <button
          onClick={dismiss}
          className="absolute right-4 top-4 rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Close"
        >
          ×
        </button>
        <div className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
          ★ Recommended Broker
        </div>
        <div className="mt-5 flex items-center gap-3">
          {broker.logo_url ? (
            <img
              src={broker.logo_url}
              alt=""
              className="h-12 w-12 rounded-xl border object-cover"
            />
          ) : (
            <div className="grid h-12 w-12 place-items-center rounded-xl border bg-primary/10 font-black text-primary">
              {broker.name[0]}
            </div>
          )}
          <div>
            <h3 className="text-xl font-black">{broker.name}</h3>
            <p className="text-xs text-muted-foreground">Officially recommended by EazyXPro</p>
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
            className="mt-4 w-full rounded-lg border px-3 py-2 text-xs text-muted-foreground hover:text-primary"
          >
            Copy partner code:{" "}
            <span className="font-mono text-primary">{broker.referral_code}</span>
          </button>
        )}
        <button
          onClick={openBroker}
          className="mt-4 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
        >
          Open {broker.name} Account ↗
        </button>
        <button
          onClick={dismiss}
          className="mt-3 w-full text-xs text-muted-foreground hover:text-foreground"
        >
          Maybe later
        </button>
      </div>
    </div>
  );
}

const SOCIALS = [
  { name: "Instagram", url: "https://instagram.com/eazyxpro", icon: Instagram, label: "Follow" },
  { name: "Facebook", url: "https://www.facebook.com/EazyXPro/", icon: Facebook, label: "Follow" },
  { name: "X", url: "https://x.com/eazyxpro", icon: Twitter, label: "Follow" },
  { name: "TikTok", url: "https://www.tiktok.com/@easyxpro", icon: Music2, label: "Follow" },
  { name: "YouTube", url: "https://youtube.com/@eazyxpro", icon: Youtube, label: "Subscribe" },
];


function LandingPage() {
  return (
    <div className="bg-background">
      <PublicAnnouncementPopup />
      <RecommendedBrokerPopup />
      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-[50%] bg-primary/20 blur-[120px]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,rgba(0,0,0,0.4))]" />
          <div className="absolute inset-0 opacity-[0.04] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:44px_44px]" />
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 text-center sm:pt-24">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border bg-surface/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            AI Chart Scanner · Built on the EazyXPro strategy vault
          </div>
          <h1 className="mt-6 text-[2.6rem] font-black leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
            Trade Smarter.
            <br />
            <span className="bg-gradient-to-r from-primary via-primary/80 to-primary/50 bg-clip-text text-transparent">
              On Autopilot.
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. EazyXPro reads it
            through the EazyXPro strategy vault and returns a full trading plan in seconds.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/auth"
              className="glow-primary rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Get Started Today →
            </Link>
            <a
              href="#how"
              className="rounded-md border px-6 py-3 text-sm font-medium hover:bg-accent"
            >
              See How It Works
            </a>
          </div>

          {/* Terminal mock */}
          <div className="mx-auto mt-14 max-w-3xl rounded-2xl border bg-surface/70 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur">
            <div className="flex items-center gap-1.5 border-b px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
              <span className="ml-3 text-[11px] text-muted-foreground">eazyxpro · live-scan</span>
            </div>
            <pre className="mono overflow-x-auto p-4 text-left text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
              {`# Chart screenshot  →  EazyXPro strategy match
POST /api/analyze
{ "images": [ "chart.png" ], "mode": "auto" }

# → structured trade plan
{ "pair": "XAUUSD", "tf": "H1", "verdict": "BUY_AFTER_RETEST",
  "entry": 2387.40, "sl": 2381.20, "tp": [2394, 2402, 2410],
  `}
              <span className="text-primary">{`"confidence"`}</span>
              {`: 87 }`}
            </pre>
          </div>
          
          {/* Stats bar */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { v: "18+", l: "Vault strategies" },
              { v: "5", l: "Trading plans" },
              { v: "24/7", l: "AI availability" },
              { v: "All", l: "Markets covered" },
            ].map((s) => (
              <div
                key={s.l}
                className="rounded-xl border bg-surface/50 px-4 py-5 text-center backdrop-blur"
              >
                <div className="text-2xl font-black text-primary sm:text-3xl">{s.v}</div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {s.l}
                </div>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* Why */}
      <Section
        title="Everything you need to trade smarter"
        subtitle="Built for serious traders who need pro-grade tools and rock-solid uptime."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              i: ScanLine,
              t: "Multi-chart Scanner",
              d: "Upload up to 10 charts at once. Pair, timeframe and mode are auto-detected — no manual toggles.",
            },
            {
              i: Brain,
              t: "Strategy Vault",
              d: "Every scan runs strictly through the EazyXPro strategy vault. Zero generic AI opinions.",
            },
            {
              i: LineChart,
              t: "Structured Trade Plans",
              d: "Entry, stop, TP1/TP2/TP3 and every confluence — copy-ready with one tap.",
            },
            {
              i: Zap,
              t: "Progress Tracking",
              d: "Re-upload the same setup later. The AI tracks your trade instead of stacking new entries.",
            },
            {
              i: ShieldCheck,
              t: "Secure Accounts",
              d: "Create an account and access the scanner immediately while your history stays tied to your login.",
            },
            {
              i: Clock,
              t: "Trading Modes",
              d: "Scalping (M1–M5), Day (M15–H1), Swing (H4+). Auto-picked from the chart you upload.",
            },
          ].map((f) => {
            const Icon = f.i;
            return (
              <div
                key={f.t}
                className="group relative overflow-hidden rounded-2xl border bg-surface/40 p-6 transition hover:border-primary/40 hover:bg-surface/60"
              >
                <div className="grid h-11 w-11 place-items-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-5 text-lg font-bold">{f.t}</div>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.d}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* Product previews */}
      <Section
        id="products"
        title="Two products. One membership."
        subtitle="Scan your own charts, or follow the desk. Take one, or take both."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {/* AI Scanner preview */}
          <div
            id="ai-scanner"
            className="group relative overflow-hidden rounded-3xl border bg-surface/50 p-6 transition hover:border-primary/40 sm:p-8"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-primary">
              <ScanLine className="h-3.5 w-3.5" /> AI Chart Scanner
            </div>
            <h3 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
              Upload a chart. Get a full trade plan.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Pair, timeframe and trading mode are detected automatically, then the chart is graded
              against every strategy in the vault — with entries, stops, targets and a confluence
              count you can act on.
            </p>

            <div className="mt-6 rounded-2xl border bg-background/70 p-4 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.8)]">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="mono">XAUUSD · H1 · Day trade</span>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 font-bold text-primary">
                  Grade A+
                </span>
              </div>
              <div className="mt-3 text-xl font-black text-primary">BUY NOW</div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                {[
                  ["Entry 1", "2387.40"],
                  ["Stop loss", "2381.20"],
                  ["TP1", "2394.00"],
                  ["TP2", "2402.60"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border px-2 py-1.5">
                    <div className="text-muted-foreground">{label}</div>
                    <div className="font-bold">{value}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/auth"
                className="glow-primary rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90"
              >
                Start Free Trial →
              </Link>
              <Link
                to="/subscribe"
                className="rounded-md border px-5 py-2.5 text-sm font-bold hover:bg-accent"
              >
                View Scanner Plans
              </Link>
            </div>
          </div>

          {/* Signals Preview */}
          <div
            id="trading-signals"
            className="group relative overflow-hidden rounded-3xl border bg-surface/50 p-6 transition hover:border-primary/40 sm:p-8"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-primary">
              <Zap className="h-3.5 w-3.5" /> Pro Signals Desk
            </div>
            <h3 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
              The EazyXPro signals desk. Straight to your device.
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
                  className="flex items-center justify-between rounded-xl border bg-background/70 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`grid h-9 w-9 place-items-center rounded-lg ${sig.d === "BUY" ? "bg-bull/10 text-bull" : "bg-bear/10 text-bear"}`}
                    >
                      <Zap className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black">
                        {sig.p} · {sig.d}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Entry: {sig.e}</div>
                    </div>
                  </div>
                  <div className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                    {sig.s}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/subscribe"
                className="glow-primary rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition hover:opacity-90"
              >
                Get Signals $11/mo →
              </Link>
              <Link
                to="/auth"
                className="rounded-md border px-5 py-2.5 text-sm font-bold hover:bg-accent"
              >
                Try Free First
              </Link>
            </div>
          </div>
        </div>
      </Section>

      {/* How it works */}
      <Section id="how" title="How it works" subtitle="From screenshot to trade plan in 30 seconds.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              n: "01",
              t: "Upload",
              d: "Drop any chart screenshot. We auto-detect pair, timeframe and trading style.",
            },
            {
              n: "02",
              t: "Scan",
              d: "The AI grades your chart against every strategy in the EazyXPro vault.",
            },
            {
              n: "03",
              t: "Plan",
              d: "Get entry, stop loss, TP1/TP2/TP3, grade and a full confluence breakdown.",
            },
            {
              n: "04",
              t: "Trade",
              d: "Copy the levels to your broker, or follow our Signals desk for live setups.",
            },
          ].map((step) => (
            <div key={step.n} className="relative rounded-2xl border bg-surface/40 p-6">
              <div className="text-3xl font-black text-primary/30">{step.n}</div>
              <h4 className="mt-2 text-lg font-bold">{step.t}</h4>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Testimonials */}
      <TestimonialsSection />

      {/* FAQ */}
      <FaqSection />

      {/* Brokers */}
      <BrokersSection />


      {/* Pricing */}
      <section id="pricing" className="border-t bg-surface/30">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="text-center">
            <h2 className="text-3xl font-black tracking-tight sm:text-5xl">Choose your plan.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground sm:text-base">
              All prices in USD. Start with the free trial, or pick the exact access you need today.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              {
                code: "free_trial",
                name: "Free Trial",
                price: "$0",
                period: "for 3 days",
                features: ["5 scans/day", "All 18+ strategies", "No card required"],
                cta: "Start Trial",
              },
              {
                code: "scanner",
                name: "Scan Pack",
                price: "$20",
                period: "one-time",
                features: ["5 scan credits", "Never expires", "Full vault access"],
                cta: "Buy Scan Pack",
              },
              {
                code: "signals",
                name: "Signals",
                price: "$11",
                period: "/month",
                features: ["Live signal desk", "Entry/SL/TP updates", "In-app notifications"],
                cta: "Get Signals",
                popular: true,
              },
              {
                code: "pro",
                name: "Pro",
                price: "$45",
                period: "/month",
                features: ["Unlimited scans", "Signals included", "Priority analysis"],
                cta: "Go Pro",
              },
              {
                code: "elite",
                name: "Elite",
                price: "$199",
                period: "/month",
                features: ["Everything in Pro", "Mentor notes", "Re-entry mode", "VIP support"],
                cta: "Go Elite",
              },
            ].map((plan) => (
              <div
                key={plan.code}
                className={`relative flex flex-col rounded-3xl border p-5 transition hover:border-primary/40 ${
                  plan.popular ? "bg-primary/10 border-primary/40" : "bg-surface/50"
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-primary-foreground">
                    Most Popular
                  </div>
                )}
                <div className="text-lg font-black">{plan.name}</div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-3xl font-black text-primary">{plan.price}</span>
                  <span className="text-xs text-muted-foreground">{plan.period}</span>
                </div>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to={plan.code === "free_trial" ? "/auth" : "/subscribe"}
                  search={plan.code === "free_trial" ? {} : { plan: plan.code }}
                  className={`mt-5 w-full rounded-xl py-2.5 text-center text-xs font-bold transition ${
                    plan.popular
                      ? "bg-primary text-primary-foreground hover:opacity-90"
                      : "border hover:bg-accent"
                  }`}
                >
                  {plan.cta}
                </Link>

              </div>
            ))}
          </div>
        </div>
      </section>


      {/* Socials / Footer */}
      <footer className="border-t bg-background py-16">
        <div className="mx-auto max-w-6xl px-4 text-center">
          <div className="flex justify-center gap-4">
            {SOCIALS.map((s) => {
              const Icon = s.icon;
              return (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grid h-10 w-10 place-items-center rounded-lg border bg-surface/50 text-muted-foreground transition hover:border-primary/50 hover:text-primary"
                  title={s.name}
                >
                  <Icon className="h-5 w-5" />
                </a>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-6 text-xs text-muted-foreground">
            <a href="/legal/privacy" className="hover:text-primary">
              Privacy Policy
            </a>
            <a href="/legal/terms" className="hover:text-primary">
              Terms of Service
            </a>
            <a href="/legal/disclaimer" className="hover:text-primary">
              Risk Disclaimer
            </a>
          </div>
          <p className="mt-8 text-[11px] text-muted-foreground/60">
            © {new Date().getFullYear()} EazyXPro. All rights reserved.
            <br />
            Trading Forex and Leveraged Financial Instruments involves significant risk.
          </p>
        </div>
      </footer>
    </div>
  );
}

function TestimonialsSection() {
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
    <Section
      title="Trader love"
      subtitle="Real reviews from the EazyXPro community — posted instantly."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => (
          <div key={t.id} className="rounded-2xl border bg-surface/40 p-5">
            <Quote className="h-5 w-5 text-primary/40" />
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t.comment}</p>
            <div className="mt-4 flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 font-bold text-primary text-xs">
                {(t.display_name || "U")[0]}
              </div>
              <div>
                <div className="text-xs font-bold">{t.display_name || "EazyXPro user"}</div>
                <div className="text-[10px] text-muted-foreground">{t.plan_label || "Member"}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function FaqSection() {
  const [open, setOpen] = useState<string | null>(null);
  const faqs = [
    {
      q: "How does the free trial work?",
      a: "Every new account gets a 3-day free trial. You can scan up to 5 charts per day and see the full strategy vault in action. No credit card required.",
    },
    {
      q: "Is the AI 100% accurate?",
      a: "No AI is perfect. EazyXPro gives you a structured, confluence-based trade plan — not a guarantee. Always use your own risk management and never risk more than you can afford to lose.",
    },
    {
      q: "What markets does the scanner cover?",
      a: "Forex, Gold (XAUUSD), Indices, Crypto and major Stocks. The engine auto-detects the pair and timeframe from your screenshot.",
    },
    {
      q: "How do the signals work?",
      a: "Our internal desk publishes live setups using the same 18+ strategy vault. Signals members get instant in-app updates for entry, take-profit and stop-loss management.",
    },
    {
      q: "Can I cancel anytime?",
      a: "Yes. Monthly plans can be cancelled at any time through your billing page. Your access stays active until the end of the current billing period.",
    },
    {
      q: "What payment methods do you accept?",
      a: "We accept all major cards and local payment methods through Paystack. All prices are in USD.",
    },
  ];
  return (
    <Section
      id="faq"
      title="Frequently Asked Questions"
      subtitle="Everything you need to know before starting."
    >
      <div className="mx-auto max-w-3xl divide-y rounded-2xl border bg-surface/40">
        {faqs.map((f) => {
          const isOpen = open === f.q;
          return (
            <div key={f.q} className="p-4">
              <button
                onClick={() => setOpen(isOpen ? null : f.q)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="text-sm font-bold sm:text-base">{f.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition ${isOpen ? "rotate-180" : ""}`}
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
                    <p className="pt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function BrokersSection() {
  const [brokers, setBrokers] = useState<Broker[]>([]);
  useEffect(() => {
    fetch("/api/admin-settings?brokers=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBrokers((d?.brokers ?? []).slice(0, 3)))
      .catch(() => {});
  }, []);
  if (!brokers.length) return null;
  return (
    <Section
      title="Recommended brokers"
      subtitle="Trusted partners we use ourselves."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {brokers.map((b) => (
          <div key={b.id} className="rounded-2xl border bg-surface/40 p-5">
            <div className="flex items-center gap-3">
              {b.logo_url ? (
                <img src={b.logo_url} alt={b.name} className="h-12 w-12 rounded-xl object-cover" />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 font-black text-primary">
                  {b.name[0]}
                </div>
              )}
              <div className="text-lg font-black">{b.name}</div>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{b.description}</p>
            <div className="mt-4 flex gap-2">
              <a
                href={b.referral_url}
                target="_blank"
                rel="noopener noreferrer"
                className="glow-primary rounded-md bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
              >
                Open Account →
              </a>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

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

    <section id={id} className="py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">{title}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground sm:text-base">
            {subtitle}
          </p>
        </div>
        {children}
      </div>
    </section>
  );
}
