import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceFingerprint } from "@/lib/device-fingerprint";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Sign in — Eazy X Capital" }, { name: "robots", content: "noindex" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const googleOAuthEnabled = import.meta.env.VITE_ENABLE_GOOGLE_OAUTH === "true";
  // Google OAuth only works on the official domain (its redirect URI is whitelisted there).
  // In the Base44 preview the origin differs, so Google is hidden and email/password handles login.
  const officialSite = import.meta.env.VITE_PUBLIC_APP_URL_OFFICIAL;
  const isOfficialSite =
    typeof window !== "undefined" && !!officialSite && window.location.origin === officialSite;
  const googleEnabled = googleOAuthEnabled && isOfficialSite;
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [trialPlan, setTrialPlan] = useState<
    "free_trial" | "scanner" | "signals" | "pro" | "elite"
  >("free_trial");
  const [trialDays, setTrialDays] = useState(3);
  const [trialEnabled, setTrialEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (data.user) navigate({ to: "/" });
        })
        .catch((e) => setErr(`Sign-in is misconfigured: ${(e as Error).message}`));
    } catch (e) {
      setErr(`Sign-in is misconfigured: ${(e as Error).message}`);
    }
  }, [navigate]);

  useEffect(() => {
    fetch("/api/admin-settings?trial-public=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (typeof data?.trial_days === "number") setTrialDays(data.trial_days);
        if (typeof data?.trial_enabled === "boolean") {
          setTrialEnabled(data.trial_enabled);
          if (!data.trial_enabled) setTrialPlan("pro");
        }
      })
      .catch(() => {
        /* keep default */
      });
  }, []);

  const google = async () => {
    setErr(null);
    if (!googleOAuthEnabled) {
      setErr(
        "Google sign-in is not configured yet. Use email + password for now, or add Google OAuth credentials in your Supabase project and set VITE_ENABLE_GOOGLE_OAUTH=true.",
      );
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin },
      });
      if (error) {
        setErr(error.message ?? "Google sign-in failed");
        setBusy(false);
        return;
      }
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const deviceFingerprint = await getDeviceFingerprint();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName,
              trial_selected_plan: trialPlan === "free_trial" ? "pro" : trialPlan,
              device_fingerprint: deviceFingerprint,
            },
          },
        });
        if (error) {
          setErr(error.message);
        } else {
          setMsg(
            `Account created. Your ${trialDays}-day free trial is ready when you sign in. Choose a plan through Paystack before the trial ends to keep access.`,
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setErr(error.message);
        else navigate({ to: "/" });
      }
    } catch (e) {
      setErr(
        `Sign-in is misconfigured: ${(e as Error).message}. This usually means VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY weren't set at build time in Render — check the web service environment variables, then redeploy.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md items-center px-6 py-12">
      <div className="w-full">
        <Link
          to="/"
          className="mb-8 flex items-center justify-center font-display text-xl font-black"
        >
          <span className="text-primary">Eazy X Capital</span>
          <span className="ml-2">Chart Scanner</span>
        </Link>

        <div className="glass rounded-2xl p-6">
          <div className="mb-6 flex rounded-lg border p-1 text-sm">
            <button
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${mode === "signin" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Sign in
            </button>
            <button
              onClick={() => setMode("signup")}
              className={`flex-1 rounded-md py-1.5 font-medium transition-colors ${mode === "signup" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Sign up
            </button>
          </div>

          <button
            onClick={google}
            disabled={busy || !googleOAuthEnabled}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-md border bg-background px-4 py-2.5 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.24 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
              />
            </svg>
            {googleOAuthEnabled ? "Continue with Google" : "Google sign-in needs Supabase setup"}
          </button>
          {!googleOAuthEnabled && (
            <p className="-mt-2 mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-300">
              Email sign-up/sign-in works through your Supabase now. To enable Google, add the
              Google OAuth client ID and secret in Supabase Auth Providers, then set
              VITE_ENABLE_GOOGLE_OAUTH=true and redeploy.
            </p>
          )}

          <div className="relative my-4 text-center text-xs text-muted-foreground">
            <span className="bg-surface px-2 relative z-10">or with email</span>
            <div className="absolute left-0 right-0 top-1/2 border-t" />
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Full name</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                    placeholder="Jane Trader"
                  />
                </div>
                <fieldset>
                  <legend className="text-xs font-medium text-muted-foreground">
                    Choose your access
                  </legend>
                  <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {(trialEnabled
                      ? [
                          {
                            id: "free_trial",
                            label: `Try free for ${trialDays} days`,
                            sub: "No payment today",
                          },
                          { id: "scanner", label: "Scan Pack", sub: "$20 one-time" },
                          { id: "signals", label: "Signals", sub: "$11/mo" },
                          { id: "pro", label: "Pro", sub: "$45/mo after trial" },
                          { id: "elite", label: "Elite", sub: "$199/mo after trial" },
                        ]
                      : ([
                          { id: "scanner", label: "Scan Pack", sub: "$20 one-time" },
                          { id: "signals", label: "Signals", sub: "$11/mo" },
                          { id: "pro", label: "Pro", sub: "$45/mo" },
                          { id: "elite", label: "Elite", sub: "$199/mo" },
                        ] as const)
                    ).map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setTrialPlan(plan.id as typeof trialPlan)}
                        className={`rounded-md border px-3 py-2 text-left text-sm transition ${trialPlan === plan.id ? "border-primary bg-primary/10 text-primary" : "hover:bg-accent"}`}
                      >
                        <span className="block font-semibold">{plan.label}</span>
                        <span className="block text-[11px] text-muted-foreground">{plan.sub}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {trialEnabled
                      ? "Trial length follows Admin Settings. Subscribe through Paystack before your trial ends to keep access."
                      : "Free trial is currently off. Choose a paid plan to continue."}
                  </p>
                </fieldset>
              </>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                placeholder="••••••••"
              />
            </div>

            {err && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                {err}
              </div>
            )}
            {msg && (
              <div className="rounded-md border border-primary/40 bg-primary/10 p-2 text-xs text-primary">
                {msg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="glow-primary w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? "Working…" : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          {mode === "signin" && (
            <div className="mt-3 text-center text-xs">
              <Link to="/forgot-password" className="text-muted-foreground hover:text-foreground">
                Forgot your password?
              </Link>
            </div>
          )}

          <div className="mt-5 border-t pt-4 text-center text-xs text-muted-foreground">
            {mode === "signin" ? (
              <>
                Don't have an account?{" "}
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className="font-semibold text-primary hover:underline"
                >
                  Sign Up
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="font-semibold text-primary hover:underline"
                >
                  Log In
                </button>
              </>
            )}
          </div>

          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            Sign in with Google or your email to access the AI scanner.
          </p>
        </div>
      </div>
    </main>
  );
}
