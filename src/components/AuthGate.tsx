import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Instagram,
  Facebook,
  Youtube,
  Music2,
  ScanLine,
  Brain,
  ShieldCheck,
  Zap,
  Clock,
  LineChart,
  ChevronDown,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Status = "loading" | "anon" | "approved";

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
        // Dismissal is per announcement, so a new one always gets seen.
        if (first && localStorage.getItem(`eazyxpro-announcement-${first.id}`) !== "1") {
          setAnnouncement(first);
          setOpen(true);
        }
      })
      .catch(() => {
        /* announcements are optional */
      });
  }, []);

  if (!open || !announcement) return null;
  const dismiss = () => {
    localStorage.setItem(`eazyxpro-announcement-${announcement.id}`, "1");
    setOpen(false);
  };


  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-3xl border border-primary/30 bg-black p-6 shadow-[0_0_80px_-20px] shadow-primary/60">
        <button
          onClick={dismiss}
          className="absolute right-4 top-4 rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          aria-label="Close"
        >
          ×
        </button>
        <div className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
          Announcement
        </div>
        <h3 className="mt-5 text-xl font-black">{announcement.title}</h3>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {announcement.body}
        </p>
        <button
          onClick={dismiss}
          className="mt-5 w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"
        >
          Got it
        </button>
      </div>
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
      .catch(() => {
        /* broker popup is optional */
      });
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
              { v: "17+", l: "Vault strategies" },
              { v: "99.9%", l: "Platform uptime" },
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
            <div
              aria-hidden
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/20 blur-[90px]"
            />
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
                  <div key={label} className="rounded-lg border bg-surface/60 px-2.5 py-2">
                    <div className="text-[9px] uppercase tracking-widest text-muted-foreground">
                      {label}
                    </div>
                    <div className="mono mt-0.5 font-bold">{value}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                {["Liquidity sweep", "H4 order block", "FVG retest", "+14 confluences"].map((c) => (
                  <span key={c} className="rounded-full border px-2 py-0.5">
                    {c}
                  </span>
                ))}
              </div>
            </div>

            <Link
              to="/auth"
              className="mt-6 inline-flex rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Scan your first chart →
            </Link>
          </div>

          {/* Signals preview */}
          <div
            id="trading-signals"
            className="group relative overflow-hidden rounded-3xl border bg-surface/50 p-6 transition hover:border-primary/40 sm:p-8"
          >
            <div
              aria-hidden
              className="pointer-events-none absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-primary/15 blur-[90px]"
            />
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-primary">
              <LineChart className="h-3.5 w-3.5" /> Trading Signals
            </div>
            <h3 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
              Signals delivered inside the platform.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              No Telegram, no noise. Every signal lands in your dashboard with the full plan, and is
              updated live as it moves to break-even, hits targets, or closes.
            </p>

            <div className="mt-6 space-y-2.5">
              {[
                { pair: "GBPJPY", side: "SELL NOW", note: "TP1 hit · stop moved to break-even" },
                { pair: "US30", side: "BUY NOW", note: "Running · TP2 in progress" },
                { pair: "EURUSD", side: "WAIT", note: "Consolidating — no entry yet" },
              ].map((s) => (
                <div
                  key={s.pair}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-background/70 px-4 py-3"
                >
                  <div>
                    <div className="mono text-sm font-bold">{s.pair}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{s.note}</div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-black tracking-wide ${
                      s.side === "WAIT"
                        ? "bg-muted text-muted-foreground"
                        : "bg-primary/15 text-primary"
                    }`}
                  >
                    {s.side}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                to="/subscribe"
                className="inline-flex rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                Get signals — R200/mo →
              </Link>
              <span className="text-[11px] text-muted-foreground">
                Included free with Pro and Elite.
              </span>
            </div>
          </div>
        </div>
      </Section>



      {/* How it works */}
      <Section id="how" title="How It Works" subtitle="Three steps. Under a minute per chart.">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              n: "01",
              t: "Upload a chart",
              d: "Drop up to 10 screenshots. Any pair, any timeframe. Pair and timeframe are auto-detected.",
            },
            {
              n: "02",
              t: "AI reads it",
              d: "The engine cross-checks the chart against every approved EazyXPro strategy — never merging rules.",
            },
            {
              n: "03",
              t: "Get the plan",
              d: "Entry zone, stop, targets, and every confluence behind the call — in plain language.",
            },
          ].map((s) => (
            <div
              key={s.n}
              className="relative overflow-hidden rounded-2xl border bg-surface/40 p-6"
            >
              <div className="mono text-xs font-bold text-primary">STEP {s.n}</div>
              <div className="mt-3 text-lg font-bold">{s.t}</div>
              <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Why choose */}
      <Section
        title="Why traders choose EazyXPro"
        subtitle="Built to save you hours — without cutting corners."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            "No more staring at charts waiting for a setup.",
            "Every signal is explained with the confluences behind it.",
            "The EazyXPro strategy vault stays private — internal names never leak.",
            "Works across Forex, Gold, Indices, Crypto, and Stocks.",
            "Mobile-first — feels like a native app on your phone.",
            "Simple UI for beginners, deep enough for veterans.",
          ].map((r) => (
            <div key={r} className="flex items-start gap-3 rounded-xl border bg-surface/40 p-4">
              <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/30 text-xs">
                ✓
              </div>
              <p className="text-sm">{r}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Pricing */}
      <PricingSection />

      {/* Recommended brokers */}
      <BrokersSection />

      {/* FAQ */}
      <Section title="Frequently Asked Questions">
        <div className="mx-auto max-w-3xl space-y-2">
          {[
            {
              q: "Do I need trading experience to use EazyXPro?",
              a: "No. Upload a chart and read the plain-language plan. Experienced traders can dig into the confluence breakdown for deeper insight.",
            },
            {
              q: "What markets does it support?",
              a: "Forex, Gold, Indices, Crypto, and Stocks. Anything with a chart screenshot works.",
            },
            {
              q: "Where does the AI's knowledge come from?",
              a: "Strictly from strategy documents uploaded to the vault. It never invents rules.",
            },
            {
              q: "Do I need to wait for approval?",
              a: "No. Approval is paused for now, so any signed-in user can access the scanner immediately.",
            },
            {
              q: "Is this financial advice?",
              a: "No. EazyXPro provides educational analysis. All trading decisions and risk are yours.",
            },
          ].map((f, i) => (
            <FaqItem key={i} q={f.q} a={f.a} />
          ))}
        </div>
      </Section>

      {/* Reviews */}
      <ReviewsSection />

      {/* Risk warning */}
      <section className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
              ⚠ Risk Warning
            </div>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">
                Trading involves substantial risk of loss.
              </strong>{" "}
              EazyXPro is an educational analysis tool and does not guarantee profits. Past
              performance does not indicate future results. Only trade with capital you can afford
              to lose. Consult a licensed financial advisor before trading.
            </p>
          </div>
        </div>
      </section>

      {/* Terms */}
      <Section title="Terms & Conditions" subtitle="The short version.">
        <div className="mx-auto max-w-3xl space-y-3 text-sm text-muted-foreground leading-relaxed">
          <p>
            <strong className="text-foreground">1. Educational use only.</strong> EazyXPro provides
            educational chart analysis based on the administrator's uploaded strategies. It is not
            financial advice.
          </p>
          <p>
            <strong className="text-foreground">2. Your risk, your decision.</strong> All trades and
            outcomes are your responsibility.
          </p>
          <p>
            <strong className="text-foreground">3. Account access.</strong> Sign in to use the
            scanner. Access rules may change if the platform needs extra protection later.
          </p>
          <p>
            <strong className="text-foreground">4. No guarantees.</strong> Confidence scores are AI
            estimates, not certainties.
          </p>
          <p>
            <strong className="text-foreground">5. Strategy privacy.</strong> Vault materials must
            not be shared, republished, or reverse-engineered.
          </p>
          <p>
            <strong className="text-foreground">6. Data.</strong> We store your scans and journal
            entries so you can review them later.
          </p>
          <p className="text-xs">By creating an account you accept these terms in full.</p>
        </div>
      </Section>

      {/* Socials live once, in the root layout footer — no duplicate strip here. */}

    </div>
  );
}

function Section({
  id,
  title,
  subtitle,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="border-t">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="mx-auto max-w-6xl px-4 py-14 sm:py-20"
      >
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
          {subtitle && (
            <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
              {subtitle}
            </p>
          )}
        </div>
        {children}
      </motion.div>
    </section>
  );
}

const LANDING_PLANS = [
  {
    name: "Scan Pack",
    price: "$20",
    cadence: "one-time",
    features: ["20 AI scans", "Pay as you go", "Scanner + re-entry access", "No subscription"],
  },
  {
    name: "Signals",
    price: "R200",
    cadence: "per month",
    features: [
      "3–5 signals every trading day",
      "Entry, stop loss and all take-profits",
      "Break-even & close-trade updates",
      "Standalone — no scanner needed",
    ],
  },
  {
    name: "Pro",
    price: "$45",
    cadence: "per month",
    features: [
      "Full dashboard + saved history",
      "Multi-image uploads",
      "Priority processing",
      "Includes the full Signals feed",
    ],
  },
  {
    name: "Elite",
    price: "$199",
    cadence: "per month",
    featured: true,
    features: [
      "Highest scan limits",
      "Scanner + Signals + knowledge base",
      "Priority support",
      "Early access to new features",
    ],
  },
];

function PricingSection() {
  return (
    <Section
      id="pricing"
      title="Simple pricing. No lock-in."
      subtitle="Start on the free trial. Upgrade only when the scanner has already earned it."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {LANDING_PLANS.map((plan) => (
          <div
            key={plan.name}
            className={`glass relative flex flex-col rounded-2xl p-6 transition hover:-translate-y-1 ${
              plan.featured
                ? "border-primary/50 shadow-[0_0_44px_-12px] shadow-primary/40"
                : "border-border/60"
            }`}
          >
            {plan.featured && (
              <span className="absolute right-4 top-4 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                BEST VALUE
              </span>
            )}
            <div className="text-sm font-bold text-muted-foreground">{plan.name}</div>
            <div className="mt-2 flex items-end gap-1">
              <span className="text-3xl font-black">{plan.price}</span>
              <span className="pb-1 text-[11px] text-muted-foreground">{plan.cadence}</span>
            </div>
            <ul className="mt-4 flex-1 space-y-2 text-xs text-muted-foreground">
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="text-primary">✓</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <Link
              to="/subscribe"
              className={`mt-5 rounded-lg px-4 py-2.5 text-center text-xs font-bold transition ${
                plan.featured
                  ? "bg-primary text-primary-foreground hover:opacity-90"
                  : "border border-border/60 hover:bg-accent"
              }`}
            >
              Choose {plan.name}
            </Link>
          </div>
        ))}
      </div>
    </Section>
  );
}

type LandingBroker = {
  id: string;
  name: string;
  logo_url: string | null;
  description: string | null;
  feature_1: string | null;
  feature_2: string | null;
  feature_3: string | null;
  referral_url: string | null;
};

function BrokersSection() {
  const [brokers, setBrokers] = useState<LandingBroker[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin-settings?brokers=1")
      .then((res) => (res.ok ? res.json() : { brokers: [] }))
      .then((data) => {
        if (!cancelled) setBrokers((data?.brokers ?? []) as LandingBroker[]);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!brokers.length) return null;

  return (
    <Section
      id="brokers"
      title="Recommended brokers"
      subtitle="Where our traders execute the setups the scanner finds."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {brokers.map((broker) => (
          <div key={broker.id} className="glass rounded-2xl p-5">
            <div className="flex items-center gap-3">
              {broker.logo_url && (
                <img
                  src={broker.logo_url}
                  alt={`${broker.name} logo`}
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-lg object-contain"
                />
              )}
              <h3 className="min-w-0 truncate font-display text-base font-black">{broker.name}</h3>
            </div>
            {broker.description && (
              <p className="mt-3 text-xs text-muted-foreground">{broker.description}</p>
            )}
            <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
              {[broker.feature_1, broker.feature_2, broker.feature_3]
                .filter(Boolean)
                .map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <span className="text-primary">✓</span>
                    <span>{feature}</span>
                  </li>
                ))}
            </ul>
            {broker.referral_url && (
              <a
                href={broker.referral_url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="mt-4 block rounded-lg bg-primary px-4 py-2 text-center text-xs font-bold text-primary-foreground transition hover:opacity-90"
              >
                Open an account
              </a>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}


function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button onClick={() => setOpen((o) => !o)} className="w-full text-left glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="font-medium text-sm">{q}</div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </div>
      {open && <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{a}</p>}
    </button>
  );
}

/* ---------------- Reviews ---------------- */

interface Review {
  id: string;
  display_name: string | null;
  plan_label: string;
  comment: string | null;
  image_urls: string[];
  country_code?: string | null;
  country_name?: string | null;
  country_flag?: string | null;
  rating?: number | null;
  created_at: string;
}

const COUNTRY_CODES =
  "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI KH CM CA CV KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW".split(
    " ",
  );
const countryNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new (Intl as any).DisplayNames(["en"], { type: "region" })
    : null;
function flagFromCode(code: string) {
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}
function countryName(code: string) {
  return countryNames?.of(code) ?? code;
}

function compressImage(file: File, maxSize = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      image.src = String(reader.result);
    };
    reader.onerror = reject;
    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Unable to compress image"));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    image.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function ReviewsSection() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [comment, setComment] = useState("");
  const [country, setCountry] = useState("ZA");
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/testimonials")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.testimonials)) setReviews(d.testimonials);
      })
      .catch(() => {
        /* noop */
      });
  }, []);

  const submit = async () => {
    if (files.length === 0) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const images = await Promise.all(files.slice(0, 6).map((file) => compressImage(file)));
      const res = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          display_name: name.trim() || null,
          email: email.trim() || null,
          comment: comment.trim() || null,
          plan_label: "Free Trial",
          country_code: country,
          country_name: countryName(country),
          country_flag: flagFromCode(country),
          rating,
          images,
        }),
      });
      if (!res.ok) {
        setStatus(await res.text());
      } else {
        await res.json();
        setName("");
        setEmail("");
        setComment("");
        setFiles([]);
        setRating(5);
        setStatus("Thanks — your testimonial was sent for admin approval.");
      }
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Section title="What Traders Say" subtitle="Approved testimonials from the EazyXPro community.">
      <div className="mx-auto max-w-4xl">
        {reviews.length > 0 && (
          <div className="mb-8 flex snap-x gap-4 overflow-x-auto pb-3">
            {reviews.slice(0, 12).map((r) => (
              <motion.article
                key={r.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="glass min-w-[290px] snap-start rounded-2xl p-5 sm:min-w-[380px]"
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/15 text-lg font-black text-primary ring-1 ring-primary/30">
                    {r.display_name?.[0]?.toUpperCase() ?? "R"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="truncate font-semibold text-sm">
                        {r.display_name || "EazyXPro Trader"}
                      </div>
                      <span className="text-base">{r.country_flag || "🌍"}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.country_name || "EazyXPro Community"} ·{" "}
                      {new Date(r.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="mt-3 text-sm text-primary">
                  {"★".repeat(Math.max(1, Math.min(5, r.rating ?? 5)))}
                  <span className="text-muted-foreground">
                    {"★".repeat(5 - Math.max(1, Math.min(5, r.rating ?? 5)))}
                  </span>
                </div>
                {r.comment && (
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    “{r.comment}”
                  </p>
                )}
                {!!r.image_urls?.length && (
                  <div className="mt-4 flex snap-x gap-2 overflow-x-auto pb-1">
                    {r.image_urls.slice(0, 6).map((url, index) => (
                      <img
                        key={`${r.id}-${index}`}
                        src={url}
                        alt="testimonial result"
                        className="h-36 w-52 shrink-0 snap-start rounded-xl border object-cover"
                      />
                    ))}
                  </div>
                )}
              </motion.article>
            ))}
          </div>
        )}

        <div className="glass rounded-2xl p-5">
          <div className="mb-3 text-sm font-semibold">Share Your Results</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="First name or initials (optional)"
              maxLength={40}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email for admin review only (optional)"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              {COUNTRY_CODES.map((code) => (
                <option key={code} value={code}>
                  {flagFromCode(code)} {countryName(code)}
                </option>
              ))}
            </select>
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value} value={value}>
                  {"★".repeat(value)}
                  {"☆".repeat(5 - value)}
                </option>
              ))}
            </select>
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 6))}
            className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How has EazyXPro helped you?"
            maxLength={400}
            rows={3}
            className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="text-[11px] text-muted-foreground">
              Upload up to 6 compressed screenshots. Submissions go to admin approval first and are
              never published automatically.
            </div>
            <button
              onClick={submit}
              disabled={submitting || files.length === 0}
              className="glow-primary rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {submitting ? "Sending…" : "Submit for approval"}
            </button>
          </div>
          {status && <div className="mt-2 text-xs text-muted-foreground">{status}</div>}
        </div>
      </div>
    </Section>
  );
}

export async function authHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase.auth.getSession();
    let token = data.session?.access_token;
    if (!token) {
      // A silently expired session was returning no header at all, which the
      // server answered with a bare 401 — try one refresh before giving up.
      const { data: refreshed } = await supabase.auth.refreshSession();
      token = refreshed.session?.access_token;
    }
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch (e) {
    console.error("[Auth] Supabase session unavailable:", (e as Error).message);
    return {};
  }
}
