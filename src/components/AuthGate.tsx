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
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,rgba(var(--primary-rgb,59_130_246)/0.15),transparent_60%)]" />
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border bg-surface/60 px-3 py-1 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            AI trading assistant · Built on your own strategy library
          </div>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-6xl">
            Stop watching charts.<br />
            <span className="text-primary">Let RFG AI Chart Scanner read them for you.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Upload chart screenshots. RFG AI Chart Scanner analyses them against the administrator's proprietary strategy library and returns a clear trading plan — entry, stop, targets, and the confluences behind them. Simple enough for beginners, powerful enough for pros.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/auth" className="glow-primary rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
              Get started — Sign up
            </Link>
            <Link to="/auth" className="rounded-md border px-6 py-3 text-sm font-medium hover:bg-accent">
              Sign in
            </Link>
          </div>
        </div>
      </section>

      {/* About */}
      <Section title="About RFG AI Chart Scanner" subtitle="What it is, in one paragraph.">
        <p className="text-sm text-muted-foreground sm:text-base leading-relaxed max-w-3xl mx-auto text-center">
          RFG AI Chart Scanner is a premium trading assistant that turns hours of chart-watching into seconds of clear analysis. Instead of guessing, you drop a screenshot and the AI applies the administrator's uploaded strategy rules to produce a structured, confluence-based trading plan. Every signal is grounded strictly in the strategies we've trained the AI on — never generic AI opinions.
        </p>
      </Section>

      {/* How it works */}
      <Section title="How It Works" subtitle="Three steps. Under a minute per chart.">
        <div className="grid gap-4 md:grid-cols-3 max-w-5xl mx-auto">
          {[
            { n: "01", t: "Upload a chart", d: "Drop up to 10 screenshots. Any pair, any timeframe. Pair and timeframe are auto-detected." },
            { n: "02", t: "AI analyses it", d: "The engine reads the chart strictly through the admin's uploaded strategy library — never merging rules." },
            { n: "03", t: "Get the plan", d: "Entry zone, stop, targets, and every confluence behind the call — in plain language." },
          ].map((s) => (
            <div key={s.n} className="glass rounded-xl p-5">
              <div className="mono text-xs text-primary">{s.n}</div>
              <div className="mt-2 font-semibold">{s.t}</div>
              <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Features */}
      <Section title="Platform Features">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto">
          {[
            { i: ScanLine, t: "Multi-chart scanner", d: "Analyse up to 10 timeframes together for real confluence." },
            { i: Brain, t: "Strategy-only AI", d: "Zero generic advice. Only the rules you've uploaded." },
            { i: LineChart, t: "Analysis history", d: "Every scan saved. Reopen, review, mark win or loss." },
            { i: Clock, t: "Trading modes", d: "Scalping, intraday, day, and swing bias." },
            { i: ShieldCheck, t: "Admin approval", d: "Private community. New members are reviewed manually." },
            { i: Zap, t: "Live news awareness", d: "High-impact events flagged as volatility risk. Coming soon." },
          ].map((f) => {
            const Icon = f.i;
            return (
              <div key={f.t} className="glass rounded-xl p-5">
                <div className="grid h-9 w-9 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="h-4 w-4" /></div>
                <div className="mt-3 font-semibold">{f.t}</div>
                <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* Why */}
      <Section title="Why Choose RFG AI Chart Scanner" subtitle="Built to save traders time — without cutting corners.">
        <div className="grid gap-3 sm:grid-cols-2 max-w-4xl mx-auto">
          {[
            "No more staring at charts for hours waiting for a setup.",
            "Every signal is explained with the confluences behind it.",
            "Your strategy library stays private — internal names are never leaked to users.",
            "Works across Forex, Gold, Indices, Crypto, and Stocks.",
            "Mobile-first — feels like a native app on your phone.",
            "Simple UI for beginners, deep enough for veterans.",
          ].map((r) => (
            <div key={r} className="flex items-start gap-3 rounded-xl border bg-surface/50 p-4">
              <div className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/20 text-primary">✓</div>
              <p className="text-sm">{r}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* FAQ */}
      <Section title="Frequently Asked Questions">
        <div className="max-w-3xl mx-auto space-y-2">
          {[
            { q: "Do I need trading experience to use RFG AI Chart Scanner?", a: "No. Upload a chart and read the plain-language plan. Experienced traders can use the confluence breakdown for deeper insight." },
            { q: "What markets does it support?", a: "Forex, Gold, Indices, Crypto, and Stocks. Anything with a chart screenshot works." },
            { q: "Where does the AI's knowledge come from?", a: "Strictly from strategy documents, notes and examples uploaded by the administrator. It never invents rules." },
            { q: "Why do I need to be approved?", a: "RFG AI Chart Scanner is a private community platform. Every new member is reviewed by the admin to keep the room clean." },
            { q: "Is this financial advice?", a: "No. RFG AI Chart Scanner provides educational analysis. All trading decisions and risk are yours." },
          ].map((f, i) => (
            <FaqItem key={i} q={f.q} a={f.a} />
          ))}
        </div>
      </Section>

      {/* Reviews */}
      <ReviewsSection />

      {/* Terms & Conditions */}
      <Section title="Terms & Conditions" subtitle="The short version.">
        <div className="mx-auto max-w-3xl space-y-3 text-sm text-muted-foreground leading-relaxed">
          <p><strong className="text-foreground">1. Educational use only.</strong> RFG AI Chart Scanner provides educational chart analysis based on the administrator's uploaded strategies. It is not financial advice, investment guidance, or a solicitation to trade.</p>
          <p><strong className="text-foreground">2. Your risk, your decision.</strong> All trades and outcomes are your responsibility. Trading involves substantial risk of loss and is not suitable for every person.</p>
          <p><strong className="text-foreground">3. Account approval.</strong> RFG AI Chart Scanner is a private, invite-approved platform. The administrator may approve, reject, suspend, or remove accounts at any time.</p>
          <p><strong className="text-foreground">4. No guarantees.</strong> Past setups, backtests, or example wins do not guarantee future results. Confidence scores are AI estimates, not certainties.</p>
          <p><strong className="text-foreground">5. Strategy privacy.</strong> Internal strategy names and admin-uploaded material must not be shared, republished, or reverse-engineered.</p>
          <p><strong className="text-foreground">6. Data.</strong> We store your scans and journal entries so you can review them later. You may request deletion at any time via the admin.</p>
          <p className="text-xs">By creating an account you accept these terms in full.</p>
        </div>
      </Section>

      {/* Contact / Social */}
      <Section title="Follow &amp; Contact" subtitle="Stay updated on platform releases, giveaways, and trading education.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 max-w-3xl mx-auto">
          {SOCIALS.map((s) => {
            const Icon = s.icon;
            return (
              <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="glass flex items-center gap-3 rounded-xl p-4 hover:border-primary/50 transition">
                <div className="grid h-10 w-10 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div>
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">{s.name}</div>
                  <div className="text-sm font-semibold">@richforeverglobal</div>
                </div>
                <div className="ml-auto text-[10px] uppercase tracking-widest text-primary">{s.label}</div>
              </a>
            );
          })}
        </div>
        <div className="mt-8 text-center">
          <Link to="/auth" className="glow-primary inline-flex rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">
            Create your account
          </Link>
        </div>
      </Section>
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="border-t">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
          {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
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
