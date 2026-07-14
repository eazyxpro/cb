import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Instagram, Facebook, Youtube, Music2, ScanLine, Brain, ShieldCheck, Zap, Clock, LineChart, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Status = "loading" | "anon" | "pending" | "rejected" | "suspended" | "approved";

export function useAuthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function check() {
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
      const { data: profile } = await supabase
        .from("profiles")
        .select("status")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (cancelled) return;
      const s = (profile?.status as Status | undefined) ?? "pending";
      setStatus(s === "approved" || s === "pending" || s === "rejected" || s === "suspended" ? s : "pending");
    }
    void check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void check();
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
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
  if (status === "pending") return <PendingState />;

  if (status === "rejected") {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-destructive">Access denied</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account request was not approved. Contact the administrator if this is a mistake.
        </p>
      </div>
    );
  }

  if (status === "suspended") {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-destructive">Account suspended</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account has been temporarily suspended. Contact the administrator.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

/* ---------------- Landing ---------------- */

const SOCIALS = [
  { name: "Instagram", url: "https://instagram.com/richforeverglobal", icon: Instagram, label: "Follow" },
  { name: "Facebook", url: "https://facebook.com/richforeverglobal", icon: Facebook, label: "Follow" },
  { name: "TikTok", url: "https://tiktok.com/@richforeverglobal", icon: Music2, label: "Follow" },
  { name: "YouTube", url: "https://youtube.com/@richforeverglobal", icon: Youtube, label: "Subscribe" },
];

function LandingPage() {
  return (
    <div className="bg-background">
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
            AI Chart Scanner · Built on your private strategy library
          </div>
          <h1 className="mt-6 text-[2.6rem] font-black leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
            Trade Smarter.<br />
            <span className="bg-gradient-to-r from-primary via-primary/80 to-primary/50 bg-clip-text text-transparent">
              On Autopilot.
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. RFG AI Chart Scanner reads it through your strategy library and returns a full trading plan in seconds.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/auth" className="glow-primary rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
              Get Started Today →
            </Link>
            <a href="#how" className="rounded-md border px-6 py-3 text-sm font-medium hover:bg-accent">
              See How It Works
            </a>
          </div>

          {/* Terminal mock */}
          <div className="mx-auto mt-14 max-w-3xl rounded-2xl border bg-surface/70 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] backdrop-blur">
            <div className="flex items-center gap-1.5 border-b px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
              <span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
              <span className="ml-3 text-[11px] text-muted-foreground">rfg-ai · live-scan</span>
            </div>
            <pre className="mono overflow-x-auto p-4 text-left text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
{`# Chart screenshot  →  RFG strategy match
POST /api/analyze
{ "images": [ "chart.png" ], "mode": "auto" }

# → structured trade plan
{ "pair": "XAUUSD", "tf": "H1", "verdict": "BUY_AFTER_RETEST",
  "entry": 2387.40, "sl": 2381.20, "tp": [2394, 2402, 2410],
  `}<span className="text-primary">{`"confidence"`}</span>{`: 87 }`}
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
              <div key={s.l} className="rounded-xl border bg-surface/50 px-4 py-5 text-center backdrop-blur">
                <div className="text-2xl font-black text-primary sm:text-3xl">{s.v}</div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why */}
      <Section title="Everything you need to trade smarter" subtitle="Built for serious traders who need pro-grade tools and rock-solid uptime.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { i: ScanLine, t: "Multi-chart Scanner", d: "Upload up to 10 charts at once. Pair, timeframe and mode are auto-detected — no manual toggles." },
            { i: Brain, t: "Strategy Vault", d: "Every scan runs strictly through your uploaded strategy library. Zero generic AI opinions." },
            { i: LineChart, t: "Structured Trade Plans", d: "Entry, stop, TP1/TP2/TP3 and every confluence — copy-ready with one tap." },
            { i: Zap, t: "Progress Tracking", d: "Re-upload the same setup later. The AI tracks your trade instead of stacking new entries." },
            { i: ShieldCheck, t: "Private Community", d: "Invite-approved access. Admin reviews every new member manually." },
            { i: Clock, t: "Trading Modes", d: "Scalping (M1–M5), Day (M15–H1), Swing (H4+). Auto-picked from the chart you upload." },
          ].map((f) => {
            const Icon = f.i;
            return (
              <div key={f.t} className="group relative overflow-hidden rounded-2xl border bg-surface/40 p-6 transition hover:border-primary/40 hover:bg-surface/60">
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

      {/* How it works */}
      <Section id="how" title="How It Works" subtitle="Three steps. Under a minute per chart.">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { n: "01", t: "Upload a chart", d: "Drop up to 10 screenshots. Any pair, any timeframe. Pair and timeframe are auto-detected." },
            { n: "02", t: "AI reads it", d: "The engine cross-checks the chart against every strategy in your vault — never merging rules." },
            { n: "03", t: "Get the plan", d: "Entry zone, stop, targets, and every confluence behind the call — in plain language." },
          ].map((s) => (
            <div key={s.n} className="relative overflow-hidden rounded-2xl border bg-surface/40 p-6">
              <div className="mono text-xs font-bold text-primary">STEP {s.n}</div>
              <div className="mt-3 text-lg font-bold">{s.t}</div>
              <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Why choose */}
      <Section title="Why traders choose RFG" subtitle="Built to save you hours — without cutting corners.">
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            "No more staring at charts waiting for a setup.",
            "Every signal is explained with the confluences behind it.",
            "Your strategy library stays private — internal names never leak.",
            "Works across Forex, Gold, Indices, Crypto, and Stocks.",
            "Mobile-first — feels like a native app on your phone.",
            "Simple UI for beginners, deep enough for veterans.",
          ].map((r) => (
            <div key={r} className="flex items-start gap-3 rounded-xl border bg-surface/40 p-4">
              <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/30 text-xs">✓</div>
              <p className="text-sm">{r}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <Section title="Frequently Asked Questions">
        <div className="mx-auto max-w-3xl space-y-2">
          {[
            { q: "Do I need trading experience to use RFG AI Chart Scanner?", a: "No. Upload a chart and read the plain-language plan. Experienced traders can dig into the confluence breakdown for deeper insight." },
            { q: "What markets does it support?", a: "Forex, Gold, Indices, Crypto, and Stocks. Anything with a chart screenshot works." },
            { q: "Where does the AI's knowledge come from?", a: "Strictly from strategy documents uploaded to the vault. It never invents rules." },
            { q: "Why do I need to be approved?", a: "RFG is a private community platform. Every new member is reviewed by the admin to keep the room clean." },
            { q: "Is this financial advice?", a: "No. RFG provides educational analysis. All trading decisions and risk are yours." },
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
            <div className="flex items-center gap-2 text-sm font-bold text-amber-400">⚠ Risk Warning</div>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Trading involves substantial risk of loss.</strong> RFG AI Chart Scanner is an educational analysis tool and does not guarantee profits. Past performance does not indicate future results. Only trade with capital you can afford to lose. Consult a licensed financial advisor before trading.
            </p>
          </div>
        </div>
      </section>

      {/* Terms */}
      <Section title="Terms & Conditions" subtitle="The short version.">
        <div className="mx-auto max-w-3xl space-y-3 text-sm text-muted-foreground leading-relaxed">
          <p><strong className="text-foreground">1. Educational use only.</strong> RFG provides educational chart analysis based on the administrator's uploaded strategies. It is not financial advice.</p>
          <p><strong className="text-foreground">2. Your risk, your decision.</strong> All trades and outcomes are your responsibility.</p>
          <p><strong className="text-foreground">3. Account approval.</strong> RFG is a private, invite-approved platform. The administrator may approve, reject or suspend accounts at any time.</p>
          <p><strong className="text-foreground">4. No guarantees.</strong> Confidence scores are AI estimates, not certainties.</p>
          <p><strong className="text-foreground">5. Strategy privacy.</strong> Vault materials must not be shared, republished, or reverse-engineered.</p>
          <p><strong className="text-foreground">6. Data.</strong> We store your scans and journal entries so you can review them later.</p>
          <p className="text-xs">By creating an account you accept these terms in full.</p>
        </div>
      </Section>

      {/* Footer */}
      <footer className="border-t bg-surface/30">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-4">
          <div className="sm:col-span-2">
            <div className="text-lg font-black">RFG <span className="text-primary">AI</span> Chart Scanner</div>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              Premium AI chart analysis for serious traders. Powered by your own strategy vault.
            </p>
            <div className="mt-4 flex gap-2">
              {SOCIALS.map((s) => {
                const Icon = s.icon;
                return (
                  <a key={s.name} href={s.url} target="_blank" rel="noreferrer" aria-label={s.name}
                    className="grid h-10 w-10 place-items-center rounded-lg border bg-background text-muted-foreground hover:border-primary/50 hover:text-primary transition">
                    <Icon className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          </div>
          <div>
            <div className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">Product</div>
            <ul className="space-y-2 text-sm">
              <li><a href="#how" className="hover:text-primary">How it works</a></li>
              <li><Link to="/auth" className="hover:text-primary">Sign in</Link></li>
              <li><Link to="/auth" className="hover:text-primary">Create account</Link></li>
            </ul>
          </div>
          <div>
            <div className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">Legal</div>
            <ul className="space-y-2 text-sm">
              <li><a href="#terms" className="hover:text-primary">Terms</a></li>
              <li><a href="#terms" className="hover:text-primary">Risk warning</a></li>
              <li><a href="#terms" className="hover:text-primary">Privacy</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground">
            <span>© 2026 RFG AI Chart Scanner. All rights reserved.</span>
            <span>@richforeverglobal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Section({ id, title, subtitle, children }: { id?: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
          {subtitle && <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">{subtitle}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button onClick={() => setOpen((o) => !o)} className="w-full text-left glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="font-medium text-sm">{q}</div>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </div>
      {open && <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{a}</p>}
    </button>
  );
}

/* ---------------- Pending ---------------- */

function PendingState() {
  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/auth";
  };
  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      </div>
      <h1 className="mt-5 text-2xl font-bold sm:text-3xl">Waiting for approval</h1>
      <p className="mt-2 text-sm text-muted-foreground sm:text-base">
        Your account is created and pending admin review. You'll unlock full access as soon as you're approved.
      </p>

      <div className="mt-8 glass rounded-2xl p-5 text-left">
        <div className="text-xs font-semibold uppercase tracking-widest text-primary text-center">While you wait</div>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Follow <span className="font-semibold text-foreground">@richforeverglobal</span> for platform updates, trading education, and future giveaways — including extra free scans for followers.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {SOCIALS.map((s) => {
            const Icon = s.icon;
            return (
              <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2.5 hover:border-primary/50 transition">
                <div className="grid h-9 w-9 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-muted-foreground">{s.name}</div>
                  <div className="truncate text-sm font-semibold">@richforeverglobal</div>
                </div>
                <div className="text-[10px] uppercase tracking-widest text-primary">{s.label}</div>
              </a>
            );
          })}
        </div>
      </div>

      <button onClick={handleSignOut} className="mt-6 rounded-md border px-4 py-2 text-sm hover:bg-accent">
        Sign out
      </button>
    </div>
  );
}

/* ---------------- Reviews ---------------- */

interface Review {
  id: string;
  name: string;
  avatar_url: string | null;
  country_code: string | null;
  comment: string;
  created_at: string;
}

function flagEmoji(cc: string | null): string {
  if (!cc || cc.length !== 2) return "🌍";
  const A = 0x1f1e6;
  const chars = cc.toUpperCase().split("").map((c) => A + (c.charCodeAt(0) - 65));
  try {
    return String.fromCodePoint(...chars);
  } catch {
    return "🌍";
  }
}

function ReviewsSection() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/reviews").then((r) => r.json()).then((d) => {
      if (Array.isArray(d.reviews)) setReviews(d.reviews);
    }).catch(() => { /* noop */ });
  }, []);

  const submit = async () => {
    if (!name.trim() || !comment.trim()) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          avatar_url: avatarUrl.trim() || null,
          comment: comment.trim(),
        }),
      });
      if (!res.ok) {
        setStatus(await res.text());
      } else {
        const d = await res.json();
        setReviews((r) => [d.review, ...r]);
        setName(""); setAvatarUrl(""); setComment("");
        setStatus("Thanks — your review is live!");
      }
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Section title="What Traders Say" subtitle="Real reviews from the community. Country auto-detected on submit.">
      <div className="mx-auto max-w-4xl">
        {reviews.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 mb-8">
            {reviews.slice(0, 6).map((r) => (
              <div key={r.id} className="glass rounded-xl p-4">
                <div className="flex items-center gap-3">
                  {r.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.avatar_url} alt={r.name} className="h-10 w-10 rounded-full border object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  ) : (
                    <div className="grid h-10 w-10 place-items-center rounded-full bg-primary/15 text-primary font-semibold">
                      {r.name[0]?.toUpperCase() ?? "?"}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="truncate font-semibold text-sm">{r.name}</div>
                      <span className="text-base leading-none" title={r.country_code ?? ""}>{flagEmoji(r.country_code)}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</div>
                  </div>
                </div>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">"{r.comment}"</p>
              </div>
            ))}
          </div>
        )}

        <div className="glass rounded-2xl p-5">
          <div className="mb-3 text-sm font-semibold">Leave a review</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={40}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="Profile picture URL (optional)"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How has RFG AI Chart Scanner helped you?"
            maxLength={400}
            rows={3}
            className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="text-[11px] text-muted-foreground">Country is auto-detected. No images are stored on our servers — paste a link (e.g. from your social profile).</div>
            <button
              onClick={submit}
              disabled={submitting || !name.trim() || !comment.trim()}
              className="glow-primary rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {submitting ? "Posting…" : "Post review"}
            </button>
          </div>
          {status && <div className="mt-2 text-xs text-muted-foreground">{status}</div>}
        </div>
      </div>
    </Section>
  );
}

export async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
